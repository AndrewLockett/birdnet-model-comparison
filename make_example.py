"""Make the page's example from two raw Analyzer combined CSVs (2.4 and 3.0 runs of the same folder).

python make_example.py path/to/2.4.csv path/to/3.0.csv

Removes folder paths, which hold your user name and site names. If there are several folders, they become "Site 1", "Site 2" and so on.
Leaves out scores below MIN_CONF, and compresses the files so the page loads quickly.
"""
import csv, gzip, random, re, sys

MIN_CONF = 0.10
MAX_RECORDINGS = 100     # a random sample, shared evenly between sites, so the page stays quick to load
COLUMNS = ["Start (s)", "End (s)", "Scientific name", "Common name", "Confidence", "File", "overlap", "min_conf"]

runs = {}
for version, path in zip(["2.4", "3.0"], sys.argv[1:3]):
    with open(path, encoding="utf-8-sig", newline="") as f:
        runs[version] = list(csv.DictReader(f))

# Group recordings by folder
sites = {}
for file in sorted({row["File"] for rows in runs.values() for row in rows}):
    folder, name = re.match(r"(.*[\\/])?(.*)", file).groups()
    sites.setdefault(folder, []).append((file, name))

random.seed(1)           # the same sample every time
new_name = {}
for number, files in enumerate(sites.values(), 1):
    for file, name in random.sample(files, min(len(files), MAX_RECORDINGS // len(sites))):
        new_name[file] = f"Site {number}/{name}" if len(sites) > 1 else name

for version, rows in runs.items():
    with gzip.open(f"data/example-{version}.csv.gz", "wt", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, COLUMNS, extrasaction="ignore")
        out.writeheader()
        for row in rows:
            if row["File"] in new_name and float(row["Confidence"]) >= MIN_CONF:
                row["File"] = new_name[row["File"]]
                row["Confidence"] = row["Confidence"][:6] if "e" not in row["Confidence"] else row["Confidence"]   # cut, not rounded, so no score crosses a cutoff
                row["min_conf"] = max(MIN_CONF, float(row["min_conf"]))
                out.writerow(row)

print(len(new_name), "recordings from", len(sites), "sites")
