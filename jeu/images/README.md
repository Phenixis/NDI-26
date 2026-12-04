# Images des œuvres

1. Dépose tes images ici (`.jpg`, `.jpeg`, `.png` ou `.webp`), avec le nom que tu veux.
2. Ouvre `js/images.js` : chaque œuvre du musée y a sa ligne.
3. Écris le chemin de l'image sur la ligne de l'œuvre, par exemple :

```js
'oeuvre-8':  'images/zidane.jpg',   // Coup de boule de Zidane (2006)
```

Une ligne laissée vide (`''`) garde le visuel actuel de l'œuvre. `npm test` vérifie que chaque chemin indiqué mène bien à un fichier.
N'utilise que des images que tu as le droit de diffuser.
