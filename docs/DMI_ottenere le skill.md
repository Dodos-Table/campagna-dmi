aperta la scheda all'indirizzo http://127.0.0.1:32177, è possibile estrarre le skill apendo la console di sviluppatore e mostrare la variabile window.DMI_SKILL_LIBRARY

Il catalogo del sito è `app/data/skills.json`. Per rigenerarlo quando l'app lo aggiorna, esegui nella stessa console e salva il risultato nel file:

```js
copy(JSON.stringify(DMI_SKILL_LIBRARY, null, 2))
```
