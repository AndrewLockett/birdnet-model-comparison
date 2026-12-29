# BirdNET Model v2.4 vs v3.0 detection comparison

A web page that compares BirdNET v2.4 and v3.0 detections from the same recordings. For each species, it shows which detections were kept, lost or gained at the cutoffs you choose.

**[Open the page](https://andrewlockett.github.io/birdnet-model-comparison/)**. It starts with an example, and there is nothing to install.

It does not say which model is right, or convert a v2.4 cutoff into a v3.0 one. Only listening can show whether a detection is real, so the page can export the gained or lost detections for review in BirdNET-Analyzer.

## Use your own data

1. Run the same folder of recordings through [BirdNET-Analyzer](https://github.com/birdnet-team/BirdNET-Analyzer) twice, once with each model. Use the same settings both times:
   - overlap 0
   - sensitivity 1.0
   - location filter off
   - minimum confidence 0.10 or lower
   - output as CSV, combined into one table
2. Save the two files with 2.4 and 3.0 in their names.
3. On the page, click **Load your own data** and choose both files.

Your files stay in your browser and nothing is saved.

## The example

10 hours of recordings from one spring day (16 April 2026) in an English broadleaved woodland. None of the detections have been checked by ear, and one place and season does not necessarily generalise to another.

## Run it locally

The page needs a web server, so opening `index.html` straight from a folder will not work. With Python installed, run this in the project folder:

```
python -m http.server 8000 --bind 127.0.0.1
```

Then open http://localhost:8000. To run the check figures (needs Node.js): `node test.js`

| File | What it does |
|---|---|
| `core.js` | All the calculations |
| `index.html`, `style.css`, `page.js` | The page |
| `test.js` | Check figures |
| `make_example.py` | Makes example files from Analyzer CSVs, without folder paths |
| `data/` | The example and the species name table |

## Licence and credits

The code is under the [MIT licence](LICENSE). The species name table is by the BirdNET team, also under the [MIT licence](data/names-LICENSE.txt). This is an independent tool, not made by the BirdNET team.
