# Table views

The app loads the checked-in WebP strips. The generator is an optional desktop tool. Flutter and Android builds require no C++ renderer or additional native library.

## Rebuild

Run from the root of `sampa-study-app`. The reference build used GCC 14, Embree 4.3.3, GLM 0.9.9.8 and libwebp 1.5.0. Debian packages are `g++ libembree-dev libglm-dev libwebp-dev`.

```sh
g++ -std=c++17 -O3 -march=native -ffast-math -fopenmp tools/table/table.cpp -o /tmp/study-table -lembree4 -lwebp
mkdir -p assets/table
OMP_NUM_THREADS=2 /tmp/study-table assets/table
```

For a single pose pass the model and pose indices after the output directory. Model IDs remain 0–5. Pose order is study, break, m1, m3, m7, m12. Rendering reads the original 310 × 350 files in `assets/poses` and `assets/masks`. Changing an input drawing may require adjusting the bridge, swatch and hem landmarks.

## Coordinate system

The origin is the center of the cushion. The camera looks down 21°. The origin projects to (208, 262) on a 416-unit square. Each strip contains five 256 px cells in the order of the first five `TableAngle` values. Right seats reflect the corresponding view. The center seat across the table uses the original full portrait directly.

The diagonal view projects the original upper body and masks over a relief surface, with articulated legs underneath. Side and rear views use the original facial UVs and material samples on fitted geometry. Unseen sides of the hair, clothing, hands and props are modeled. This is a reconstruction of angles missing from the source drawings. RGB in the lossless tint strip represents hair, skin and clothing coverage respectively. The badge is drawn separately.

After regeneration run `flutter test` and inspect the room captures in `test-output`. Update `release/SOURCE-MANIFEST.sha256` for changed tracked files.
