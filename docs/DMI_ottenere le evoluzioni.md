aperta la scheda all'indirizzo http://127.0.0.1:32177, è possibile estrarre le evoluzioni apendo la console di sviluppatore e mostrare la variabile window.DMI_EVOLUTION_TREES

Il sito usa solo i bonus alle stats di ogni evoluzione, in `app/data/bonusEvoluzioni.json`. Per rigenerarlo quando l'app aggiorna il catalogo, esegui nella stessa console e salva il risultato nel file:

```js
copy(JSON.stringify(Object.fromEntries(DMI_EVOLUTION_TREES.flatMap((t) => t.lines.flatMap((l) => Object.values(l.nodes).map((n) => [n.name, n.bonusStats ?? {}]))))))
```
