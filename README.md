# The Esuerte–Badinas Family Tree

An interactive family tree for the descendants of **Salome Esuerte & Cayetano Badinas**: one oak, four roots, 512 people across 6 generations. Built from "SALOME ESUERTE FAMILY TREE-EDITED.pptx".

- Tap a family root (Natividad, Balbina, Margarito, Remedios) and it grows its sons and daughters. Tap another family and the first one pulls back up while the new one roots down.
- Tap anyone with children to grow their branch (the little number is how many children). Tap them again to fold it back.
- **See the whole family tree** zooms out to a fan of every root. Scroll or pinch to zoom in and read names.
- A breadcrumb trail shows where you are, families you left fade back, and tapping the oak shakes down a few leaves and returns home.
- Search for anyone, drag to pan, `Esc` goes back.

## Add faces
Every person has a circle waiting for a face. A spouse shows as a line under their partner; tap the person and use the ♥ chip on the card to give the spouse a face too.

- **Quick way:** click a person, then **Add a face**. The photo is stored in that browser only.
- **For everyone who visits:** put a square-ish photo in `img/faces/` named after the person, and list it in `faces.js`:
  ```js
  window.FACES = {
    "james-lloyd-mina": "img/faces/james-lloyd-mina.jpg"
  };
  ```
  The exact file name is shown at the bottom of each person's card.

## Fix or add a person
Open `data.js`. One line per person, two spaces of indent per generation, `Person | Spouse | Second spouse`.

## Files
`index.html`, `style.css`, `app.js`, `data.js`, `faces.js`: no build step, no dependencies.

## Run locally
Open `index.html`, or serve the folder with any static server. Deploys as-is to GitHub Pages.

The page carries `noindex`, so search engines are asked not to list it.
