# BirdNET Model v2.4 vs v3.0 detection comparison

A web page that compares BirdNET v2.4 and v3.0 detections from the same recordings. For each species, it shows which detections were kept, lost or gained at the cutoffs you choose.

**[Open the page](https://andrewlockett.github.io/birdnet-model-comparison/)**. It starts with an example, and there is nothing to install.

It does not say which model is right, or give one v3.0 cutoff to replace your v2.4 one, because the change is different for every species. Only listening can show whether a detection is real, so the page can export the gained or lost detections for review in BirdNET-Analyzer.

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

60 hours of recordings over six spring days (14 to 19 April 2026) in an English broadleaved woodland. None of the detections have been checked by ear, and one place and season does not necessarily generalise to another.

A second, labelled example uses 543 one-minute recordings from seven sites in Scotland, Germany, Poland, Sweden and Ukraine, from the [WABAD dataset](https://doi.org/10.5281/zenodo.17293588). Experts labelled the birds in them, so it can show how many lost and gained detections match a label. Species that do not occur at a site were left out for both models.

## Files

| File | What it does |
|---|---|
| `core.js` | All the calculations |
| `index.html`, `style.css`, `page.js` | The page |
| `test.js` | Check figures |
| `make_example.py` | Makes example files from Analyzer CSVs, without folder paths |
| `make_labelled.py` | Checks Analyzer CSVs against WABAD's expert labels |
| `data/` | The examples and the species name table |

## Licence and credits

The code is under the [MIT licence](LICENSE). The species name table is by the BirdNET team, also under the [MIT licence](data/names-LICENSE.txt). The labelled example's two result files are not covered by the MIT licence: they are for [non-commercial use only](data/labelled-LICENSE.txt). This is an independent tool, not made by the BirdNET team.
