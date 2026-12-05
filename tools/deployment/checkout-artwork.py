"""Materialize the complete pinned Git tree for the existing artwork tests."""

import argparse
import os
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


# Leave room in the Actions cache for the audit manifest and npm dependencies.
IMAGE_BUDGET = 6 * 1024**3
FETCH_WORKERS = 4


def git(*args, **kwargs):
    return subprocess.run(["git", *args], check=True, **kwargs)


def git_output(*args):
    return git(*args, stdout=subprocess.PIPE).stdout


def git_path(name):
    return Path(os.fsdecode(git_output("rev-parse", "--path-format=absolute", "--git-path", name).strip()))


def missing_objects():
    # Inspect this revision only. The partial clone already contains its trees.
    listing = git_output("rev-list", "--objects", "--no-object-names", "--missing=print", "HEAD^{tree}")
    return [line[1:] for line in listing.splitlines() if line.startswith(b"?")]


def write_image_pack(path, budget=IMAGE_BUDGET):
    listing = git_output("ls-tree", "-r", "-l", "-z", "HEAD", "--", "public/assets/cards")
    images = []
    for entry in listing.split(b"\0"):
        if entry:
            metadata, filename = entry.split(b"\t", 1)
            mode, kind, oid, size = metadata.split()
            if kind == b"blob" and mode == b"100644" and filename.endswith(b".webp"):
                images.append((filename.startswith(b"public/assets/cards/downloads/"), filename, oid, int(size)))
    # Cover all smaller display exports first, then as many downloads as fit.
    selected = {}
    total = 0
    for _, _, oid, size in sorted(images):
        if oid not in selected and total + size <= budget:
            selected[oid] = size
            total += size
    if not selected:
        raise ValueError("No card images selected for the source cache")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as temp:
        packed = Path(temp) / "images.pack"
        with packed.open("wb") as out:
            git("pack-objects", "--stdout", "--window=0", "--threads=2",
                input=b"\n".join(selected) + b"\n", stdout=out)
        packed.replace(path)
    print(f"Saved {len(selected)} unique image blobs ({total:,} source bytes).", flush=True)


def restore_image_pack(path):
    # Index in isolation. Git validates the pack before either file becomes visible.
    # A hard link avoids holding two copies of a multi-gigabyte pack on the runner.
    pack_dir = git_path("objects/pack")
    pack_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=pack_dir) as temp:
        staged = Path(temp) / "images.pack"
        try:
            os.link(path, staged)
        except OSError:
            shutil.copyfile(path, staged)
        digest = git_output("index-pack", "--strict", "--threads=2", str(staged)).strip().decode("ascii")
        staged.replace(pack_dir / f"pack-{digest}.pack")
        staged.with_suffix(".idx").replace(pack_dir / f"pack-{digest}.idx")


def fetch_missing(objects):
    if not objects:
        return
    # Independent fetches share Git's immutable object store, never refs or shallow locks.
    # Including the checkout config retains the remote URL and the runner's authentication.
    config = git_path("config")
    env = {**os.environ, "GIT_OBJECT_DIRECTORY": str(git_path("objects"))}
    streams = min(FETCH_WORKERS, len(objects))
    with tempfile.TemporaryDirectory() as temp:
        def fetch_group(number):
            directory = Path(temp) / str(number)
            git("init", "--bare", "--quiet", str(directory))
            git("--git-dir", str(directory), "-c", f"include.path={config}", "-c", "core.bare=true",
                "-c", "protocol.version=2", "-c", "fetch.negotiationAlgorithm=noop",
                "-c", "fetch.unpackLimit=1", "-c", "fetch.fsckObjects=true",
                "fetch", "--quiet", "--no-write-fetch-head", "--no-tags", "--no-recurse-submodules",
                "--no-auto-maintenance", "--refmap=", "--filter=blob:none", "--stdin", "origin",
                input=b"\n".join(objects[number::streams]) + b"\n", env=env)

        print(f"Fetching {len(objects)} missing Git objects in {streams} streams.", flush=True)
        with ThreadPoolExecutor(max_workers=streams) as pool:
            list(pool.map(fetch_group, range(streams)))


def checkout(path):
    missing = missing_objects()
    if path.is_file():
        try:
            restore_image_pack(path)
            remaining = missing_objects()
            print(f"Reused {len(missing) - len(remaining)} current objects from cached images.", flush=True)
            missing = remaining
        except (OSError, subprocess.CalledProcessError) as error:
            print(f"Image source cache unavailable ({error}); fetching from Git.", flush=True)
    try:
        fetch_missing(missing)
        if missing_objects():
            raise RuntimeError("The parallel fetch did not return the complete tree")
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Retrying with the complete pinned source snapshot ({error}).", flush=True)
        commit = git_output("rev-parse", "HEAD").strip().decode("ascii")
        git("-c", "protocol.version=2", "fetch", "--refetch", "--no-filter", "--no-tags",
            "--no-recurse-submodules", "--no-auto-maintenance", "--depth=1", "origin", commit)
    git("-c", "checkout.workers=4", "sparse-checkout", "disable")
    if missing_objects():
        raise RuntimeError("Full artwork audit requires every object in the pinned Git tree")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["checkout", "seed"])
    parser.add_argument("pack", type=Path)
    args = parser.parse_args()
    if args.command == "checkout":
        checkout(args.pack)
    else:
        write_image_pack(args.pack)
