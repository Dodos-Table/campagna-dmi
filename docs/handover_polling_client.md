# Handover: polling breve in `useFeedAttivita.ts`

Destinatario: una sessione di Claude Code che lavora sul repo `campagna-dmi` (SPA React su `https://dmi.dodos-table.it`).
Obiettivo: adeguare il ciclo di ricezione della bacheca `https://dodos-table.it/dmi-campo/` al nuovo comportamento del server, che è passato dal **long-poll** al **polling breve**.

Leggi prima `app/lib/useFeedAttivita.ts` e `app/lib/attivitaHosting.ts`, poi adegua il codice che trovi. Non riscriverlo da zero.

---

## 1. Cosa è cambiato sul server

Prima, `GET events.php?since=N` restava in attesa fino a 10 s, finché non arrivava un evento nuovo. Per questo il client poteva richiamarlo subito dopo ogni risposta.

Su hosting condiviso questo teneva occupato un processo PHP per ogni visitatore e le richieste fallivano (503, timeout, "database is locked").

Ora `events.php?since=N` **risponde subito**, in qualche decina di ms, anche quando non ci sono eventi nuovi (`events: []`).

**Il contratto non cambia**: stessi file, stessi parametri, stessa forma delle risposte (`{ lastId, events: [{ id, ts, data }] }`), stessa deduplicazione per `id`.

---

## 2. Modifica richiesta

Oggi il ciclo fa:
1. `GET events.php`: legge il cursore;
2. se `lastId > 0`: `GET events.php?since=0`, cioè tutto lo storico;
3. poi richiama subito `GET events.php?since=<lastId>`, all'infinito.

Con il server nuovo il punto 3 diventerebbe un flusso continuo di richieste, decine al secondo per ogni visitatore. Quindi:

- **Dopo ogni risposta riuscita, aspetta `POLL_MS = 2500` ms prima della richiesta successiva.** Il ritardo massimo per vedere un evento pubblicato da altri diventa circa 2,5 s.
- **La pausa va interrotta** quando il componente viene smontato o la scheda del browser diventa nascosta. Il ciclo oggi si ferma in quei casi, e la pausa non deve tenerlo vivo né far partire una richiesta dopo lo smontaggio. Usa un `setTimeout` cancellabile o una pausa legata all'`AbortSignal` che il ciclo usa già, se c'è.
- **Lascia invariato il backoff sugli errori** (da 3 a 30 s). Il `POLL_MS` vale solo dopo le risposte 2xx; dopo un errore resta il backoff.
- **Consigliato: un timeout sulla `fetch` di `events.php`**, per esempio `AbortSignal.timeout(10_000)`. Il client non ne aveva uno perché il long-poll doveva poter restare appeso. Ora una risposta oltre 10 s indica un problema, e senza timeout fermerebbe il ciclo. Trattalo come un errore, quindi con il backoff.

Non cambiare:
- il caricamento iniziale (cursore, poi `since=0`), che non va ritardato;
- la gestione di `since > lastId` (archivio azzerato): il client si riallinea al `lastId` ricevuto;
- `cache: "no-store"` e la deduplicazione per `id`.

Controlla anche **altri cicli** che chiamano `scaricaEventi` o `events.php` (per esempio in `useCampo.ts`): se esistono e non passano da `useFeedAttivita.ts`, devono avere la stessa pausa.

---

## 3. Ordine di rilascio

1. **Prima il client** con la pausa. Funziona anche con il server vecchio: aggiunge solo 2,5 s di ritardo dopo ogni risposta del long-poll.
2. **Poi** si caricano i PHP nuovi su `dodos-table.it/dmi-campo/`, che sono già pronti.

Nell'ordine inverso, i visitatori con la versione vecchia del sito martellerebbero il server.

---

## 4. Come verificare

In locale (`http://localhost:5173`, origine già ammessa dal CORS), con il tab Network del browser aperto:
- `/attivita` e `/campo` fanno una richiesta `events.php?since=…` circa ogni 2,5 s, mai due in contemporanea, e ciascuna risponde in meno di 1 s.
- Su due browser, una voce o una scheda pubblicata da uno compare sull'altro entro circa 3 s.
- Con la scheda del browser nascosta non partono richieste; tornando sulla pagina il ciclo riparte dal cursore.
- Cambiando pagina o smontando il componente non restano timer attivi: nessuna richiesta dopo la navigazione.
- Con la rete disattivata (DevTools, "Offline") parte il backoff da 3 s fino a 30 s. Riattivando la rete il ciclo riprende.

Se esistono test per `useFeedAttivita.ts`, aggiorna quelli che si aspettano una nuova richiesta subito dopo la risposta. Usa i fake timer per far avanzare `POLL_MS`.
