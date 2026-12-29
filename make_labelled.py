"""Make the labelled example: two Analyzer combined CSVs (2.4 and 3.0) checked against WABAD's expert labels.

python make_labelled.py path/to/2.4.csv path/to/3.0.csv "path/to/Pooled annotations.csv" path/to/species-lists

Adds a column, expert_label: 1 if the 3-second window overlaps an expert label for the same species, otherwise 0.
Leaves out species that do not occur at a site. The species-lists folder has one text file for each WABAD site, such as GLEN.txt,
with one scientific name per line. The same list is used for both models. Ours came from the BirdNET 2.4 location model (whole year,
threshold 0.03).
Removes folder paths. Writes data/labelled-2.4.csv.gz and data/labelled-3.0.csv.gz.
"""
import csv, gzip, re, sys
from collections import defaultdict
from pathlib import Path

COLUMNS = ["Start (s)", "End (s)", "Scientific name", "Common name", "Confidence", "File", "overlap", "min_conf", "expert_label"]

def read(path, encoding="utf-8-sig"):
    with open(path, encoding=encoding, newline="") as f:
        return list(csv.reader(f))

def rows(path, encoding="utf-8-sig"):
    head, *body = read(path, encoding)
    return [dict(zip(head, r)) for r in body]

# The 3.0 name of each species, so that renamed species still match
to_30 = {}
names = read("data/names-2.4-to-3.0.csv")[1:]
for r in names:
    if r[2]: to_30[r[2]] = r[2]
for r in names:
    if r[2]: to_30[r[0]] = r[2]

labels, unknown = defaultdict(list), set()
labelled_files = set()
for r in rows(sys.argv[3], "latin-1"):
    labelled_files.add(r["Recording"])
    if r["Species"] in to_30:
        labels[r["Recording"], to_30[r["Species"]]].append((float(r["Begin_Time_(s)"]), float(r["End_Time_(s)"])))
    else:
        unknown.add(r["Species"])

in_range = {}                                            # site -> the 3.0 names of the species on its list
for path in Path(sys.argv[4]).glob("*.txt"):
    in_range[path.stem] = {to_30.get(name) for name in path.read_text(encoding="utf-8").splitlines()}

no_labels, left_out = set(), 0
for version, path in zip(["2.4", "3.0"], sys.argv[1:3]):
    with gzip.open(f"data/labelled-{version}.csv.gz", "wt", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, COLUMNS, extrasaction="ignore")
        out.writeheader()
        for r in rows(path):
            r["File"] = re.split(r"[\\/]", r["File"])[-1]
            if r["File"] not in labelled_files: no_labels.add(r["File"])
            sp = to_30.get(r["Scientific name"]) if version == "2.4" else r["Scientific name"]
            if sp not in in_range[r["File"].split("_")[0]]:
                left_out += 1
                continue
            times = labels.get((r["File"], sp), [])
            start, end = float(r["Start (s)"]), float(r["End (s)"])
            r["expert_label"] = int(any(b < end and e > start for b, e in times))
            out.writerow(r)

print(left_out, "detections left out, because the species is not on the site's list")
print(len(no_labels), "recordings have no labels at all, so check these belong in the comparison:", sorted(no_labels)[:10])
print(len(unknown), "labelled species are not in the BirdNET name table:", sorted(unknown)[:10])
