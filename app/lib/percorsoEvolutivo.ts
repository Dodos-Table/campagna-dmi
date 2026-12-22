import type {
    AlberoEvolutivo,
    ArcoEvoluzione,
    BonusEvoluzione,
    NodoEvoluzioneData,
} from "~/types/evoluzioni";
import type { DmiBonuses, DmiEvolutionStep, DmiExport } from "~/types/dmi";
import bonusEvoluzioni from "~/data/bonusEvoluzioni.json";

/**
 * Bonus di ogni evoluzione del catalogo dell'app: la scheda riporta solo quelli già ottenuti.
 * shortcut: copia statica, da rigenerare quando l'app aggiorna il catalogo
 * (vedi `docs/DMI_ottenere le evoluzioni.md`).
 */
const CATALOGO = new Map<string, DmiBonuses>(Object.entries(bonusEvoluzioni));

/** Ordine di visualizzazione dei bonus, uguale a quello della scheda nell'app DMI. */
const SIGLE_BONUS: (keyof DmiBonuses)[] = ["HP", "MP", "ATK", "DEF", "AGL", "INTMEN"];

function testo(valore: unknown): string {
    return typeof valore === "string" ? valore.trim() : "";
}

/** Confronto fra nomi di evoluzione provenienti da campi diversi dello snapshot. */
function stessoNome(a: string, b: string): boolean {
    return a.toLocaleLowerCase() === b.toLocaleLowerCase();
}

function nomeMostro(dati: DmiExport): string {
    return testo(dati.character.identity.monsterName) || "Scheda senza nome";
}

/** Riga sotto il titolo: famiglia, linea evolutiva e livello, saltando i campi vuoti. */
function sottotitolo(dati: DmiExport): string | undefined {
    const identity = dati.character.identity;
    const giocatore = testo(identity.playerName);
    const linea = testo(identity.evolutionLine) || testo(identity.evolutionTree);

    const pezzi = [
        giocatore,
        testo(identity.family),
        linea,
        typeof identity.level === "number" ? `Lv. ${identity.level}` : "",
    ].filter(Boolean);

    return pezzi.length > 0 ? pezzi.join(" · ") : undefined;
}

function bonusVisibili(bonuses: DmiBonuses | undefined): BonusEvoluzione[] {
    if (!bonuses) return [];

    return SIGLE_BONUS.flatMap((sigla) => {
        const valore = bonuses[sigla];
        if (typeof valore !== "number" || valore === 0) return [];
        return [{ sigla, valore: valore > 0 ? `+${valore}` : `${valore}` }];
    });
}

function quando(createdAt: string | undefined): string | undefined {
    if (!createdAt) return undefined;
    const data = new Date(createdAt);
    return Number.isNaN(data.getTime()) ? createdAt : data.toLocaleDateString("it-IT");
}

/**
 * Ordina i passi dal più vecchio al più recente.
 * Le date mancanti o non parsabili non devono riordinare nulla: l'indice fa da
 * spareggio, così quei passi restano dove li ha messi l'app.
 */
function inOrdine(storia: DmiEvolutionStep[]): DmiEvolutionStep[] {
    return storia
        .map((passo, indice) => {
            const t = passo.createdAt ? new Date(passo.createdAt).getTime() : Number.NaN;
            return { passo, indice, t: Number.isNaN(t) ? null : t };
        })
        .sort((a, b) => (a.t !== null && b.t !== null ? a.t - b.t : 0) || a.indice - b.indice)
        .map((v) => v.passo);
}

/**
 * L'app salva le evoluzioni disponibili in un'unica stringa, unite da ", ".
 * Alcuni nomi contengono a loro volta una virgola: il catalogo dice quali pezzi riunire.
 */
function evoluzioniDisponibili(valore: unknown): string[] {
    const nomi: string[] = [];
    for (const pezzo of testo(valore).split(",").map(testo).filter(Boolean)) {
        const unito = `${nomi.at(-1)}, ${pezzo}`;
        if (CATALOGO.has(unito)) nomi[nomi.length - 1] = unito;
        else nomi.push(pezzo);
    }
    return [...new Set(nomi)];
}

/**
 * Costruisce il percorso evolutivo del personaggio a partire da `evolutionHistory`:
 * una catena lineare di evoluzioni ottenute, che si dirama nelle evoluzioni disponibili.
 */
export function percorsoEvolutivo(dati: DmiExport): AlberoEvolutivo {
    const identity = dati.character.identity;

    const nodi: NodoEvoluzioneData[] = inOrdine(dati.character.evolutionHistory ?? []).map(
        (passo, indice) => ({
            // L'id deve essere univoco e stabile: ReactFlow rimonta i nodi se cambia.
            id: passo.id ?? `passo-${indice}`,
            nome: testo(passo.label) || testo(passo.nodeName) || "Evoluzione senza nome",
            tipo: "passo",
            sorgente: testo(passo.source) || undefined,
            bonus: bonusVisibili(passo.bonuses),
            quando: quando(passo.createdAt),
        }),
    );

    // Storia vuota: la scheda conosce comunque la forma corrente, meglio un nodo che niente.
    if (nodi.length === 0) {
        const forma =
            testo(identity.currentEvolution) ||
            testo(identity.evolutionStart) ||
            testo(identity.species);
        if (forma) nodi.push({ id: "attuale", nome: forma, tipo: "passo" });
    }

    const archi: ArcoEvoluzione[] = nodi
        .slice(1)
        .map((nodo, indice) => ({ da: nodi[indice].id, a: nodo.id }));

    // Ogni evoluzione disponibile è un ramo a sé, che parte dall'ultimo passo.
    const ultimo = nodi.at(-1);
    for (const nome of evoluzioniDisponibili(identity.nextEvolution)) {
        if (ultimo && stessoNome(ultimo.nome, nome)) continue;
        const id = `prossimo-${nome}`;
        nodi.push({ id, nome, tipo: "prossimo", bonus: bonusVisibili(CATALOGO.get(nome)) });
        if (ultimo) archi.push({ da: ultimo.id, a: id });
    }

    const corrente = testo(identity.currentEvolution);
    const passi = nodi.filter((n) => n.tipo === "passo");
    const attuale =
        passi.find((n) => corrente && stessoNome(n.nome, corrente)) ?? passi.at(-1);
    if (attuale) attuale.attuale = true;

    return {
        id: dati.character.id,
        titolo: nomeMostro(dati),
        sottotitolo: sottotitolo(dati),
        nodi,
        archi,
    };
}
