import { useEffect, useRef, useState } from "react";
import { scaricaEventi } from "~/lib/attivitaHosting";
import type { StatoFeed } from "~/types/attivita";

/** Attesa dopo una caduta, raddoppiata a ogni tentativo fallito. */
const BACKOFF_INIZIALE_MS = 3_000;
const BACKOFF_MASSIMO_MS = 30_000;
/** Pausa fra una risposta riuscita e la richiesta successiva: il server risponde subito. */
const POLL_MS = 2_500;

function attendi(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((risolvi) => {
        const timer = setTimeout(risolvi, ms);
        signal.addEventListener("abort", () => {
            clearTimeout(timer);
            risolvi();
        }, { once: true });
    });
}

export interface FeedAttivita<T> {
    eventi: T[];
    stato: StatoFeed;
    errore: string | null;
}

/**
 * Feed condiviso quasi in tempo reale, senza WebSocket: polling breve.
 * `?since=N` risponde subito (anche con `events: []`), quindi fra una risposta
 * riuscita e la successiva si aspetta `POLL_MS`; dopo un errore vale il backoff.
 *
 * `attivo` a `false` non apre nulla: la pagina mostra il feed solo a scheda
 * collegata, e interrogare la bacheca per contenuto che nessuno sta guardando
 * è solo traffico sprecato.
 *
 * `base` è la bacheca da ascoltare; `normalizza` sceglie quali eventi tenere
 * e in che forma (`null` = scartato). Entrambi devono essere stabili: ogni
 * cambio riavvia il ciclo.
 */
export default function useFeedAttivita<T extends { id: number }>(
    base: string,
    attivo: boolean,
    normalizza: (grezzo: unknown) => T | null,
): FeedAttivita<T> {
    const [eventi, setEventi] = useState<T[]>([]);
    const [stato, setStato] = useState<StatoFeed>("avvio");
    const [errore, setErrore] = useState<string | null>(null);
    // Sopravvive ai riavvii del ciclo: alla ripresa si riparte da qui invece di
    // riscaricare tutto lo storico a ogni ritorno sulla scheda.
    const cursore = useRef<number | null>(null);
    // Ogni cambio di visibilità rilancia l'effect: nascosta lo ferma, tornata in
    // primo piano lo riavvia. È anche il modo per riprendere dopo la pausa.
    const [ripresa, setRipresa] = useState(0);

    useEffect(() => {
        const alCambioVisibilita = () => setRipresa((n) => n + 1);

        document.addEventListener("visibilitychange", alCambioVisibilita);
        return () => document.removeEventListener("visibilitychange", alCambioVisibilita);
    }, []);

    useEffect(() => {
        if (!attivo) return;

        // A scheda nascosta non ha senso interrogare la bacheca: alla riapertura
        // si riparte da `lastId` e si recupera tutto.
        if (typeof document !== "undefined" && document.hidden) return;

        const controller = new AbortController();
        const { signal } = controller;

        /** Unisce i nuovi eventi scartando gli id già in lista (una ripresa può ripeterli). */
        const aggiungi = (nuovi: T[]) => {
            if (nuovi.length === 0) return;

            setEventi((precedenti) => {
                const visti = new Set(precedenti.map((e) => e.id));
                const inediti = nuovi.filter((e) => !visti.has(e.id));
                return inediti.length === 0 ? precedenti : [...precedenti, ...inediti];
            });
        };

        /** Primo avvio: cursore e storico. */
        const avvia = async () => {
            // Senza `since` la risposta porta solo il cursore.
            const iniziale = await scaricaEventi(base, null, normalizza, signal);
            if (signal.aborted) return;

            // Con archivio vuoto `?since=0` sarebbe una richiesta inutile (e col
            // server vecchio resterebbe appesa): lo storico si chiede solo se c'è.
            if (iniziale.lastId <= 0) {
                cursore.current = iniziale.lastId;
                return;
            }

            const storico = await scaricaEventi(base, 0, normalizza, signal);
            if (signal.aborted) return;

            aggiungi(storico.eventi);
            cursore.current = Math.max(iniziale.lastId, storico.lastId);
        };

        /** Un giro di polling: chiede gli eventi successivi a `da`. */
        const attendiNovita = async (da: number) => {
            const risposta = await scaricaEventi(base, da, normalizza, signal);
            if (signal.aborted) return;

            // Cursore oltre `lastId`: archivio azzerato sul server. Si riparte da
            // cursore e storico, altrimenti i nuovi id (bassi) non arriverebbero mai.
            if (risposta.lastId < da) {
                cursore.current = null;
                return;
            }

            aggiungi(risposta.eventi);
            cursore.current = risposta.lastId;
        };

        /** Segnala la caduta, aspetta, e restituisce l'attesa del prossimo tentativo. */
        const inciampa = async (e: unknown, attesa: number) => {
            setStato("disconnesso");
            setErrore(e instanceof Error ? e.message : "Errore sconosciuto dalla bacheca.");

            await attendi(attesa, signal);
            return Math.min(attesa * 2, BACKOFF_MASSIMO_MS);
        };

        const ciclo = async () => {
            let attesa = BACKOFF_INIZIALE_MS;

            while (!signal.aborted) {
                try {
                    const da = cursore.current;
                    if (da === null) await avvia();
                    else await attendiNovita(da);

                    if (signal.aborted) return;

                    setStato("connesso");
                    setErrore(null);
                    attesa = BACKOFF_INIZIALE_MS;

                    // Interrotta dall'abort (smontaggio, scheda nascosta): il while esce.
                    await attendi(POLL_MS, signal);
                } catch (e: unknown) {
                    if (signal.aborted) return;
                    attesa = await inciampa(e, attesa);
                }
            }
        };

        void ciclo();

        return () => controller.abort();
    }, [base, attivo, ripresa, normalizza]);

    return { eventi, stato, errore };
}
