// Offline orthographic turntable for SamPa Study. No renderer ships in the app.
// During modeling +Y points out of the reader's chest. Z = 0 is the cushion.
// Units, camera and the angle order are shared with TableAngle in design.dart.
#include <embree4/rtcore.h>
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>
#include <webp/encode.h>
#include <webp/decode.h>
#include <cstring>
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>
#include <algorithm>
#include <stdexcept>
using namespace glm;
using std::string;
using std::vector;
using V = vec3;
using M = mat3;
constexpr float kPi = 3.14159265f;
const V X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
M rot(V axis, float deg) {
  return M(rotate(mat4(1), radians(deg), axis));
}
float sq(float f) {
  return f * f;
}
float sat(float v) {
  return clamp(v, 0.f, 1.f);
}
V rgb(unsigned n) {
  return V((n >> 16) & 255, (n >> 8) & 255, n & 255) / 255.f;
}
enum Part { plain, hair, skin, cloth };
struct Paint {
  V color;
  Part part;
  int sample = -1;
  bool portrait = false;
  float shine, grain;
  Paint(unsigned c, Part p = plain, float s = .04f, float g = .045f)
      : color(rgb(c)), part(p), shine(s), grain(g) {}
  Paint tone(float f) const {
    auto p = *this;
    p.color *= f;
    return p;
  }
};
struct Vertex {
  V pos, normal;
};
vector<Vertex> vertices;
vector<uvec3> faces;
vector<Paint> paints;
struct Frame {
  V origin;
  M axes;
  V at(V p) const { return origin + axes * p; }
};
Frame frame{V(0), M(1)};
void grid(int start, int u, int v, Paint paint) {
  for (int i = 0; i < v; i++)
    for (int j = 0; j < u; j++) {
      int a = start + i * u + j, b = start + i * u + (j + 1) % u;
      faces.push_back({a, b, a + u});
      faces.push_back({a + u, b, b + u});
      paints.insert(paints.end(), 2, paint);
    }
}
float power(float a, float p) {
  return copysignf(powf(fabsf(a), p), a);
}
// Rounded boxes and ellipsoids share a continuous analytic normal.
void puff(Paint p, V center, V size, float exponent = 1.f, M spin = M(1), int seg = 24) {
  M r = frame.axes * spin;
  int offset = vertices.size(), rings = seg / 2;
  for (int i = 0; i <= rings; i++) {
    float lat = kPi * (float(i) / rings - .5f);
    for (int j = 0; j < seg; j++) {
      float lon = 2 * kPi * j / seg;
      V a(cosf(lat) * cosf(lon), cosf(lat) * sinf(lon), sinf(lat));
      auto shape = [&](float e) { return V(power(a.x, e), power(a.y, e), power(a.z, e)); };
      vertices.push_back(
          {frame.at(center) + r * (shape(exponent) * size), r * normalize(shape(2.f - exponent) / size)});
    }
  }
  grid(offset, seg, rings, p);
}
// Swept variable-radius clay cords. Smooth tangents at each knot.
void cord(Paint p, vector<vec4> knots, int seg = 12, int steps = 4) {
  int offset = vertices.size();
  vector<vec4> path;
  for (int i = 0; i + 1 < int(knots.size()); i++) {
    auto a = knots[std::max(i - 1, 0)], b = knots[i], c = knots[i + 1],
         d = knots[std::min(i + 2, int(knots.size() - 1))];
    for (int k = 0; k < steps; k++) {
      float t = float(k) / steps;
      path.push_back(
          b + .5f * t * ((c - a) + t * ((2.f * a - 5.f * b + 4.f * c - d) + t * (3.f * (b - c) + d - a))));
    }
  }
  path.push_back(knots.back());
  int last = int(path.size()) - 1;
  V axis(0);
  for (int i = 0; i <= last; i++) {
    vec4 v = path[std::min(i + 1, last)] - path[std::max(i - 1, 0)];
    V t = normalize(V(v));
    if (!i) axis = abs(t.x) < .9f ? X : Z;
    axis = normalize(axis - dot(axis, t) * t);
    V side = cross(axis, t);
    for (int k = 0; k < seg; k++) {
      float a = 2 * kPi * k / seg;
      V n = axis * cosf(a) + side * sinf(a);
      vertices.push_back({frame.at(V(path[i]) + n * std::max(.01f, path[i].w)),
                          frame.axes * normalize(n - t * (v.w / length(V(v))))});
    }
  }
  grid(offset, seg, last, p);
}
void threadLine(Paint p, float radius, std::initializer_list<V> points) {
  vector<vec4> line;
  for (auto pt : points) line.emplace_back(pt, radius);
  cord(p, line, 8);
  puff(p, line.front(), V(radius), 1, M(1), 10);
  puff(p, line.back(), V(radius), 1, M(1), 10);
}
const Paint paper(0xffedc7), sole(0xcbb092), espresso(0x39211b), gold(0xffbf47, plain, .21f, .03f);
struct Student {
  Paint complexion, locks, top, pants, shoe;
};
enum Pose { reading, coffee, notebook, checklist, cheer, trophy };
const char* names[] = {"study", "break", "m1", "m3", "m7", "m12"};

struct Texture {
  int w, h;
  vector<u8vec4> pixels;
  void read(string file) {
    FILE* in = fopen(file.c_str(), "rb");
    if (!in) throw std::runtime_error(file);
    fseek(in, 0, SEEK_END);
    vector<unsigned char> data(ftell(in));
    rewind(in);
    if (fread(data.data(), 1, data.size(), in) != data.size()) throw std::runtime_error(file);
    fclose(in);
    auto raw = WebPDecodeRGBA(data.data(), data.size(), &w, &h);
    if (!raw || w != 310 || h != 350) throw std::runtime_error(file);
    pixels.resize(w * h);
    memcpy(pixels.data(), raw, w * h * 4);
    WebPFree(raw);
  }
  vec4 at(int x, int y) const {
    if (x < 0 || y < 0 || x >= w || y >= h) return vec4(0);
    return vec4(pixels[y * w + x]) / 255.f;
  }
};
Texture source, selectors[3];
int character;
Pose action;
// Position of the bridge of the nose in the six existing 310x350 pose files.
// It is used as the UV origin on the cheek/forehead surface, not as a new face.
const vec2 bridge[6][6] = {{{150, 100}, {161, 84}, {160, 82}, {167, 81}, {151, 71}, {152, 75}},
                           {{148, 100}, {157, 87}, {157, 80}, {155, 79}, {149, 75}, {161, 80}},
                           {{159, 100}, {160, 88}, {154, 73}, {143, 77}, {159, 66}, {155, 76}},
                           {{168, 92}, {166, 76}, {157, 73}, {155, 73}, {160, 68}, {148, 73}},
                           {{150, 102}, {158, 86}, {158, 85}, {156, 82}, {149, 69}, {157, 78}},
                           {{163, 90}, {159, 79}, {154, 75}, {150, 78}, {158, 70}, {152, 73}}};
const vec2 materialSamples[6][5] = {{{141, 34}, {145, 111}, {218, 180}, {105, 272}, {102, 324}},
                                    {{144, 37}, {141, 108}, {216, 170}, {110, 272}, {114, 318}},
                                    {{143, 34}, {162, 109}, {98, 173}, {137, 269}, {138, 324}},
                                    {{124, 49}, {165, 107}, {100, 183}, {128, 270}, {137, 322}},
                                    {{141, 46}, {157, 110}, {213, 171}, {176, 277}, {131, 322}},
                                    {{119, 47}, {165, 99}, {101, 190}, {137, 261}, {138, 326}}};
Texture fabric;
Paint swatch(int index, Part label, float gain) {
  Paint p(0xffffff, label);
  p.sample = index;
  vec2 uv = materialSamples[character][index];
  V sum(0);
  for (int y = -6; y <= 6; y++)
    for (int x = -6; x <= 6; x++) sum += V(fabric.at(uv.x + x, uv.y + y));
  p.color = sum * (gain / 169.f);
  return p;
}
void loadPose(int m, Pose pose) {
  character = m;
  action = pose;
  string id = "model" + std::to_string(m) + "_", stem = id + names[pose];
  fabric.read("assets/poses/" + id + "study.webp");
  source.read("assets/poses/" + stem + ".webp");
  const char* labels[] = {"hair", "skin", "outfit"};
  for (int i = 0; i < 3; i++) selectors[i].read("assets/masks/" + stem + "_" + labels[i] + ".webp");
}
Frame skull;
V surfaceTone(Paint paint, V pt) {
  if (paint.sample < 0) return paint.color;
  vec2 uv = materialSamples[character][paint.sample];
  // Mirror-repeat a swatch of the original felt/knit across unseen surfaces.
  float u = pt.x + .65f * pt.y, v = pt.z - .65f * pt.y;
  auto wrap = [](float d) { return abs(mod(d, 32.f) - 16) - 8; };
  V texel = V(fabric.at(uv.x + wrap(u), uv.y + wrap(v)));
  V mid = V(fabric.at(uv.x, uv.y));
  return max(V(.025f), paint.color + .5f * clamp(texel - mid, V(-.037f), V(.037f)));
}

Student materials() {
  return {swatch(1, skin, 1.13f), swatch(0, hair, .94f), swatch(2, cloth, 1.08f), swatch(3, plain, 1.03f),
          swatch(4, plain, character == 4 ? .88f : 1.f)};
}
void head(int model, Pose pose) {
  auto [s, h, shirt, pants, shoes] = materials();

  float nod = pose == reading ? -6 : pose == coffee ? 1 : pose == cheer ? 15 : pose == trophy ? -4 : 0;
  float lean = pose == reading ? 14 : pose == coffee ? 7 : pose == cheer ? -9 : 9;
  frame = {{0, lean, pose == reading ? 160 : 162},
           rot(Z, 12) * rot(X, nod) *
               rot(Y, pose == coffee  ? -6
                      : pose == cheer ? 5
                                      : 0)};
  skull = frame;
  Paint portrait = s;
  portrait.portrait = true;
  puff(portrait, {0, 0, 0}, {49, 46, 51}, .94f, M(1), 40);
  for (float side : {-1.f, 1.f}) {
    if (model != 2) {
      puff(s, {side * 48, 0, -6}, {9, 7, 12});
      puff(s.tone(.76), {side * 52, 5, -6}, {4, 3, 7});
      if (model == 1 || model == 5) {
        vector<vec4> hoop;
        for (int i = 0; i <= 12; i++)
          hoop.push_back({side * (51 + 6 * cosf(i * kPi / 6)), 4, -20 + 8 * sinf(i * kPi / 6), 1.6});
        cord(gold, hoop, 8, 2);
      }
      if (model == 3) puff(paper, {side * 51, 6, -14}, V(3.6));
    }
    if (model == 3) {
      // The arms and rims need thickness past the edge of the face UV.
      threadLine(espresso, 2, {{side * 43, 40, 1}, {side * 52, 24, 3}, {side * 51, 2, 3}});
      vector<vec4> rim;
      for (int i = 0; i <= 16; i++) {
        float a = kPi * i / 8.f;
        rim.push_back({side * (22 + 20 * cosf(a)), 47 - 6 * cosf(a), 1 + 19 * sinf(a), 1.9});
      }
      cord(espresso, rim, 8, 2);
    }
  }
  puff(s.tone(1.04), {0, 46, -7}, {5.4, 5.3, 4.4});
  if (model == 2) {  // Scarf, rolled rim and a folded tail over one shoulder.
    puff(h, {0, -13, 4}, {60, 55, 64}, .94, M(1), 40);
    puff(h.tone(.94), {0, -31, -32}, {55, 38, 53});
    vector<vec4> rim;
    for (int i = 0; i <= 32; i++) {
      float a = kPi * i / 16;
      rim.push_back({46 * cosf(a), 26 - 6 * sinf(a), 49 * sinf(a) + 1, 9.5f});
    }
    cord(h.tone(1.09), rim, 16, 2);
    for (int j = 0; j < 3; j++)
      cord(h.tone(1.f - j * .07f),
           {{-45, 3, -24 - 12 * j, 14},
            {-35, 25, -40 - 9 * j, 12},
            {2, 31, -50 - 8 * j, 11},
            {38, 21, -40 - 8 * j, 12},
            {48, -8, -22 - 13 * j, 16}},
           18);
    cord(h, {{-34, 8, -40, 15}, {-45, -8, -62, 20}, {-38, -22, -90, 21}, {-16, -14, -122, 3}}, 20);
  } else if (model == 3 || model == 5) {
    bool longHair = model == 5;
    puff(h, {0, -17, 9}, {60, 50, 59}, .9f);
    puff(h, {0, -31, -14}, {64, 40, 52}, .89f);
    for (int i = -4; i <= 4; i++) {
      float side = i * .25f, a = abs(side);
      float x = side * 52, y = -57 + 39 * a * a;
      Paint lock = h.tone(.93f + .10f * cosf(i * 8.f));
      float swing = cosf(i * 1.35f) * 8;
      if (longHair)
        cord(lock,
             {{x * .55, -15, 49, 10},
              {x * .93, y * .75, 26, 19},
              {x * 1.14, y, -15, 18},
              {x * 1.14 + swing, y - 1, -50, 17},
              {x * 1.23 - swing, y, -75, 18},
              {x * 1.2 + swing, y, -112, 16},
              {x * 1.1, y, -142, 9},
              {x, y, -149, 1}},
             18);
      else
        cord(lock,
             {{x * .48, -18, 51, 10},
              {x * .79, y * .75, 37, 17},
              {x * 1.05, y - 1, -2, 18},
              {x * 1.2, y, -24, 19},
              {x * 1.13, y + 7, -44 + 5 * a, 14},
              {x * .85, y + 4, -47, 1}},
             18);
    }
    for (float side : {-1.f, 1.f}) {
      cord(h.tone(1.06f),
           {{side * -4, 0, 51, 12},
            {side * 25, 12, 43, 21},
            {side * 46, 7, 16, 17},
            {side * 54, -3, -9, 12},
            {side * 53, -22, -32, 7},
            {side * 46, -26, -35, 1}},
           18);
      if (longHair)
        cord(h,
             {{side * 50, -7, 8, 13},
              {side * 57, -3, -24, 13},
              {side * 64, 8, -46, 14},
              {side * 56, 7, -73, 12},
              {side * 65, 2, -99, 12},
              {side * 55, -11, -120, 1}},
             16);
    }
    cord(h.tone(1.12f),
         {{-50, 17, 5, 1},
          {-45, 30, 17, 13},
          {-25, 36, 34, 16},
          {-8, 31, 49, 15},
          {14, 24, 52, 15},
          {31, 12, 44, 10},
          {44, 10, 31, 1}},
         20);
    cord(h.tone(.98f), {{9, 26, 37, 4}, {23, 32, 39, 11}, {40, 25, 25, 10}, {52, 22, 18, 8}, {55, 18, 12, 1}},
         16);
  } else {
    // Thick locks, dense curls, and the short coiled fade.
    bool tight = model == 4;
    puff(h, {0, -12, 18}, {53, 49, 46});
    puff(h, {0, -22, -2}, {51, 36, 37});
    if (tight || model == 1) {
      float radius = tight ? 11 : 16;
      for (int row = 0; row < 5; row++) {
        int count = (tight ? 17 : 13) - std::max(0, row - 2) * 3;
        for (int i = 0; i < count; i++) {
          float a = 2 * kPi * (i + .33f * row) / count;
          float r = (tight ? 48 : 53) - (row == 4 ? 31 : row == 3 ? 12 : 0);
          float z = row * (tight ? 13 : 14) + 10 + 3 * sinf(9 * a + 3 * row);
          if (row < 2 && sinf(a) > .54f) z += tight ? 16 : 25;
          if (!tight && sinf(a) < .46f) z -= 11;
          float k = radius * (1 + .10 * cosf(i * 2 + row));
          V pt(r * cosf(a), r * sinf(a) - 7, z);
          puff(h.tone(1 + .12f * sinf(i * 7 + row)), pt, {k * 1.1, k, k}, 1, M(1), 16);
          if (!tight)
            puff(h.tone(1.04f), pt + V{6 * cosf(a + .63), 6 * sinf(a + .63), 7}, V(k * .71f), 1, M(1), 16);
        }
      }
      if (!tight)
        for (int j = 0; j < 9; j++) {
          float a = kPi * (1 + j / 8.f);
          puff(h, {49 * cosf(a), 49 * sinf(a) - 12, -18}, {18, 17, 20});
        }
    } else {
      for (int j = 0; j < 13; j++) {
        float a = 2 * kPi * j / 13;
        V d(cosf(a), sinf(a), 0), u(-d.y, d.x, 0);
        float bottom = -21 + 57 * sat(d.y + .22f) + 7 * sinf(46 * a);
        float drift = 11 * cosf(j * 2.7f);
        if (d.y < 0) {
          cord(h.tone(.92f + .12f * sinf(j * 3.4f)),
               {vec4(42.f * d - Y * 12.f + Z * 25.f, 8), vec4(52.f * d - Y * 14.f + Z * 17.f + u * 5.f, 15),
                vec4(50.f * d - Y * 17.f + Z * 4.f - u * 8.f, 16),
                vec4(45.f * d - Y * 16.f - Z * 4.f - u * 20.f, 10),
                vec4(39.f * d - Y * 13.f - Z * 8.f - u * 24.f, 2)},
               16);
        }
        cord(h.tone(1 + .1f * sinf(j * 3.4f)),
             {vec4(12.f * d - 6.f * Y + 47.f * Z, 11), vec4(34.f * d - 8.f * u - 4.f * Y + 44.f * Z, 16),
              vec4(49.f * d + (drift + 2.f) * u - 6.f * Y + (bottom * .28f + 24) * Z, 16),
              vec4(50.f * d + (12.f - drift) * u - 7.f * Y + bottom * Z, 13),
              vec4(40.f * d + 6.f * u - 5.f * Y + (bottom - 7) * Z, 1)},
             16);
      }
      cord(h, {{-38, -21, 25, 4}, {-28, -5, 52, 17}, {4, 3, 63, 16}, {24, -7, 56, 13}, {21, -21, 48, 3}}, 18);
      cord(h.tone(1.07f),
           {{-49, 19, 10, 3},
            {-41, 33, 19, 14},
            {-27, 39, 41, 17},
            {-5, 33, 54, 16},
            {15, 26, 49, 13},
            {22, 18, 44, 2}},
           16);
      cord(h, {{-28, 32, 48, 6}, {-9, 43, 44, 13}, {4, 48, 35, 10}, {-2, 48, 25, 6}, {-10, 46, 22, 1}}, 16);
      cord(h, {{13, -4, 52, 8}, {13, -19, 62, 11}, {22, -30, 73, 6}, {20, -34, 80, 1}}, 12);
    }
  }
  frame = {V(0), M(1)};
}

// Hinged book. The two open pages face the reader and taper toward the spine.
void book(bool open, bool checks) {
  Paint cover = checks ? Paint(0xbf8750) : Paint(0x90472c);
  frame = {{0, open ? 78 : 70, open ? 80 : 87}, rot(X, open ? -30 : -14)};
  if (open) {
    Frame save = frame;
    for (float side : {-1.f, 1.f}) {
      frame.axes = save.axes * rot(Z, -side * 21);
      puff(cover, {side * 24, 3, 0}, {25, 2.4, 32}, .16);
      puff(paper, {side * 23, -3, 1}, {22, 5.2, 30}, .21);
      threadLine(cover.tone(1.3), .65, {{4 * side, 5, 28}, {44 * side, 5, 28}});
      for (int j = -3; j <= 3; j++) {
        float len = j == 3 ? 24 : 37;
        threadLine(sole.tone(.88f), .65, {{side * 6, -8.f, 6 * j}, {side * len, -8.f, 6 * j}});
      }
    }
    frame = save;
    puff(cover.tone(.88), {0, 3, 0}, {5, 4, 32}, .6);
  } else {
    puff(cover, {0, -2, 0}, {34, 4, 41}, .16);
    puff(paper, {0, 2, 0}, {32, 3, 39}, .13);
    if (!checks) {
      puff(cover.tone(1.23f), {0, 6, 0}, {34, 2, 41}, .15);
      for (int j = -3; j <= 3; j++) puff(espresso, {-32, 3, 10 * j}, {6, 9, 1.8f});
      puff(paper, {3, 8, 19}, {15, 1, 6}, .17);
    } else
      for (float j : {-22.f, 0.f, 22.f}) {
        for (float sign : {-1.f, 1.f})
          threadLine(Paint(0x427545), 2,
                     {{-25, 5.6 * sign, j}, {-19, 5.6 * sign, j - 5}, {-12, 5.6 * sign, j + 6}});
        threadLine(espresso, 1.35, {{-5, 5.4, j}, {23, 5.4, j}});
      }
  }
  frame = {V(0), M(1)};
}
void cup() {
  frame = {{2, 63, 136}, rot(X, 19)};
  const Paint porcelain(0xffecc8, plain, .12);
  puff(porcelain, {0, 0, 0}, {17, 17, 18}, .53);
  puff(espresso, {0, 0, 18}, {15, 15, 1});
  vector<vec4> lip, handle;
  for (int i = 0; i <= 16; i++) {
    float a = kPi * i / 8;
    lip.push_back({17 * cosf(a), 17 * sinf(a), 17, 1.55});
    handle.push_back({-17 + 10 * cosf(a), 0, 1 + 11 * sinf(a), 3});
  }
  cord(porcelain, lip, 10, 2);
  cord(porcelain, handle, 10, 2);
  frame = {V(0), M(1)};
}
void award() {
  puff(espresso, {0, 65, 58}, {31, 19, 10}, .34);
  puff(gold, {0, 84, 58}, {13, .7f, 5}, .4);
  puff(gold, {0, 65, 79}, {6, 6, 18}, .42);
  puff(gold, {0, 65, 102}, {17, 9, 17});
  for (int j = 0; j < 5; j++) {
    float a = j * 2 * kPi / 5;
    V d(sinf(a), 0, cosf(a));
    cord(gold,
         {{0, 65, 102, 12},
          vec4(V(0, 65, 102) + d * 15.f, 11),
          vec4(V(0, 65, 102) + d * 31.f, 3),
          vec4(V(0, 65, 102) + d * 33.f, .4)},
         16);
  }
}
void legs(int m) {
  auto [s, h, t, p, l] = materials();
  puff(p, {0, 0, 23}, {49, 40, 27}, .76);
  for (float a : {-1.f, 1.f}) {
    // A single continuous bent trouser leg. Knee and heel stay put in every pose.
    float x = 22 * a;
    cord(p,
         {{x, -29, 24, 1},
          {x, -13, 23, 21},
          {x, 43, 21, 23},
          {x, 69, 21, 22},
          {x, 78, 6, 21},
          {x, 75, -27, 20},
          {x, 70, -61, 21},
          {x, 70, -69, 17},
          {x, 70, -71, 1}},
         22);
    puff(p.tone(1.055), {x, 70, -62}, {21, 21, 6}, .7);
    puff(l, {x, 76, -78}, {20, 26, 16}, .66);
    puff(l, {x, 90, -87}, {21, 33, 13}, .63);
    puff(m == 1 ? espresso : sole, {x, 90, -97}, {21, 34, 5}, .54);
    for (int i = 0; i < 3; i++)
      threadLine(paper, 1.4,
                 {{x - 10, 92 + 4 * i, -70 - 2 * i},
                  {x, 96 + 4 * i, -69 - 2 * i},
                  {x + 10, 92 + 4 * i, -70 - 2 * i}});
    if (m == 4) {
      puff(p.tone(.92f), {x + a * 19, 46, 14}, {7, 18, 19}, .3);
      puff(p.tone(1.05f), {x + a * 24, 46, 24}, {4, 18, 5}, .4);
    }
  }
}
void body(int m, Pose pose) {
  auto [s, h, t, p, l] = materials();
  bool hoodie = m == 0, jacket = m == 4 || m == 5;
  float lean = pose == reading ? 8 : pose == cheer ? -6 : 4;

  puff(s, {0, lean, 108}, {20, 19, 29});
  puff(t, {0, lean * .5f, 67}, {45, 34, 46}, .70f, rot(X, -lean * .6));
  puff(t.tone(.93f), {0, 1, 34}, {46, 35, 10}, .59f);
  if (hoodie) {
    puff(t, {0, -22, 91}, {56, 39, 28});
    cord(t.tone(1.06f),
         {{-32, 19, 91, 9},
          {-45, -10, 109, 14},
          {-28, -42, 93, 15},
          {10, -51, 87, 16},
          {37, -36, 98, 17},
          {44, 0, 105, 14},
          {28, 31, 96, 9}},
         18);
    for (float side : {-1.f, 1.f}) {
      threadLine(paper, 2, {{side * 18, 35, 100}, {side * 14, 40, 82}, {side * 15, 41, 67}});
      puff(sole, {side * 15, 41, 67}, {3, 3, 5});
    }
    puff(t, {0, 33, 45}, {26, 6, 13}, .53f);
  } else if (jacket) {
    puff(m == 4 ? p.tone(.55f) : paper, {0, 33, 70}, {18, 6, 38}, .42);
    for (float side : {-1.f, 1.f}) {
      puff(t, {side * 26, 31, 69}, {15, 7, 40}, .32);
      puff(t.tone(1.13), {side * 23, 36, 95}, {12, 6, 18}, .28, rot(Y, -side * 45));
      puff(t.tone(.89), {side * 28, 39, 75}, {10, 2, 10}, .34);
      for (int i = 0; i < 3; i++) puff(sole, {side * 13, 39, 40 + i * 18}, {2, 2, 2});
    }
  } else {
    puff(t.tone(.94f), {0, lean, 103}, {31, 27, 13}, .62);
    if (m == 2) {
      puff(p, {0, 0, 36}, {46, 36, 8}, .65);
      puff(gold, {0, 37, 36}, {9, 2, 7}, .3);
    }
  }
  for (float a : {-1.f, 1.f}) {
    V shoulder(a * 39, lean, 89), elbow(a * 56, 31, 54), hand(a * 41, 71, 76);
    if (pose == coffee) {
      if (a < 0 || m == 2 || m == 5) {
        elbow = {a * 59, 40, 77};
        hand = {a * 22, 64, 126};
      } else {
        elbow = {a * 60, 21, 54};
        hand = {a * 35, 65, 52};
      }
    }
    if (pose == notebook || pose == checklist) hand = {a * 34, 74, 78};
    if (pose == trophy) hand = {a * 32, 67, 61};
    bool raised = pose == cheer || (pose == checklist && a < 0 && m != 2 && m != 1);
    if (raised) {
      elbow = pose == cheer ? V(a * 83, 2, 120) : V(a * 61, 27, 74);
      hand = pose == cheer ? V(a * 109, 10, 160 + 7 * a) : V(a * 72, 45, 119);
    }
    V dir = normalize(hand - elbow);
    float thick = hoodie ? 21 : 18;
    V cuff = hand - dir * 15.f;
    cord(t,
         {vec4(shoulder - X * a * 13.f, 4), vec4(shoulder, thick),
          vec4(mix(shoulder, elbow, .65f), thick * .97f), vec4(elbow, thick),
          vec4(mix(elbow, cuff, .56f), thick * .95f), vec4(cuff, thick * .83f), vec4(cuff + dir * 6.f, 4)},
         20);
    cord(t.tone(.91),
         {vec4(cuff - dir * 8.f, thick * .85f), vec4(cuff - dir * 2.f, thick * .92f),
          vec4(cuff + dir * 4.f, thick * .86f), vec4(cuff + dir * 6.f, 7)},
         20, 2);
    puff(s, hand, V(13, 13, 14), .84);
    for (int j = -1; j < 3; j++) puff(s, hand + V(-4 * a, 9, j * 5 - 2), {10, 6, 3.8}, .88, rot(Y, 9 * a));
    puff(s.tone(1.04), hand + V(-8 * a, 2, 9), {6, 8, 8}, 1, rot(Y, 26 * a));
  }
  if (pose == coffee) cup();
  if (pose == reading || pose == notebook || pose == checklist) book(pose == reading, pose == checklist);
  if (pose == trophy) award();
}

RTCDevice device;
RTCScene scene;
RTCScene buildScene(size_t triangleCount) {
  RTCScene scene = rtcNewScene(device);
  RTCGeometry mesh = rtcNewGeometry(device, RTC_GEOMETRY_TYPE_TRIANGLE);
  rtcSetSharedGeometryBuffer(mesh, RTC_BUFFER_TYPE_VERTEX, 0, RTC_FORMAT_FLOAT3, vertices.data(), 0,
                             sizeof(Vertex), vertices.size());
  rtcSetSharedGeometryBuffer(mesh, RTC_BUFFER_TYPE_INDEX, 0, RTC_FORMAT_UINT3, faces.data(), 0, sizeof(uvec3),
                             triangleCount);
  rtcCommitGeometry(mesh);
  rtcAttachGeometry(scene, mesh);
  rtcReleaseGeometry(mesh);
  rtcCommitScene(scene);
  return scene;
}
RTCRay ray(V origin, V d, float far) {
  RTCRay ray{};
  ray.org_x = origin.x;
  ray.org_y = origin.y;
  ray.org_z = origin.z;
  ray.dir_x = d.x;
  ray.dir_y = d.y;
  ray.dir_z = d.z;
  ray.tnear = .01f;
  ray.tfar = far;
  ray.mask = ~0u;
  return ray;
}
bool clear(V p, V d, float range) {
  RTCRay r = ray(p, d, range);
  rtcOccluded1(scene, &r);
  return r.tfar > 0;
}
struct Seed {
  unsigned v;
  float get() {
    v ^= v << 13;
    v ^= v >> 17;
    v ^= v << 5;
    return v * (1.f / 4294967296.f);
  }
};
V shade(V pt, V n, Paint p, V eye, V right, Seed& seed, int samples) {
  V t = normalize(cross(n, abs(n.z) < .94f ? Z : X)), b = cross(n, t);
  V sun = normalize(-right * .9f + Z * 1.35f + eye * .5f);
  V fill = normalize(right + Z - eye * .6f);
  float ambient = 0, light = 0, rim = 0;
  pt += n * .12f;
  float phase = seed.get(), shift = seed.get();
  for (int i = 0; i < samples; i++) {
    float f = (i + shift) / samples, a = (phase + i * .618034f) * 2 * kPi;
    V offset = (t * cosf(a) + b * sinf(a)) * sqrtf(f);
    ambient += clear(pt, n * sqrtf(1 - f) + offset, 15 + seed.get() * 70);
    V key = normalize(sun + offset * .57f);
    if (dot(n, key) > 0 && clear(pt, key, 400)) light += dot(n, key);
    if (dot(n, fill) > 0 && clear(pt, normalize(fill + offset * .65f), 400)) rim += dot(n, fill);
  }
  ambient /= samples;
  light /= samples;
  rim /= samples;
  V halfAngle = normalize(sun + eye);
  float facing = sat(dot(n, eye));
  float spec = powf(sat(dot(halfAngle, n)), p.shine > .1f ? 58 : 19) * p.shine * light;
  float edge = sq(1 - facing);
  V albedo = surfaceTone(p, pt);
  if (p.portrait) {
    V local = transpose(skull.axes) * (pt - skull.origin);
    // Keep the original expression and eyewear in profile. The cup
    // covers the bottom of the face in the break reference.
    vec2 uv = bridge[character][action] + vec2(local.x * (character == 3 ? .88f : .76f), -local.z * .82f);
    vec4 original = source.at(uv.x, uv.y);
    float coverage = smoothstep(12.f, 28.f, local.y) * original.a;
    if (action == coffee) coverage *= smoothstep(-16.f, -7.f, local.z);
    albedo = mix(albedo, V(original) * 1.13f, coverage);
  }
  V base = albedo * (V(.43f, .36f, .345f) + V(.41f, .45f, .48f) * ambient) * (.94f + .105f * n.z);
  V color = base + albedo * (V(.34f, .31f, .265f) * light + V(.23f, .18f, .155f) * rim);
  color += spec + V(1, .86, .75) * (.115f * rim + .064f * light + .11f * ambient * edge);
  if (pt.z < 0) color *= .84f + .13f * sat(-pt.z / 110);
  color += p.grain * (seed.get() + seed.get() - 1.f);
  return min(color, V(1));
}
using Byte = unsigned char;
int byte(float f) {
  return int(sat(f) * 255 + .5f);
}
constexpr int sizePx = 256;
// Project the actual posed upper body and all three original selectors over
// a relief surface. Local depth follows the head, shoulders, forearms and
// props. The legs use the seat bearing separately so the knees fit the chair.
struct SurfaceSample {
  vec2 uv;
  float depth = -1000;
};
constexpr int aa = 2, resolution = sizePx * aa;
using Projection = vector<SurfaceSample>;
Projection projectSource() {
  Projection surface(resolution * resolution);
  const int m = character;
  bool reverse = (m == 0 || m == 1 || m == 4);
  float sign = reverse ? -1.f : 1.f;
  float angle = radians(reverse || m == 3 ? 22.f : 29.f);
  float pitch = radians(21.f);
  auto point = [&](vec2 uv) {
    V p((uv.x - 155) * sign, 0, 245 - uv.y);
    float horizontal = p.x;
    float cap = sat(1.f - sq(horizontal / 72) - sq((uv.y - 77) / 77));
    float shoulders = sat(1.f - sq(horizontal / 85));
    float arms = action == cheer ? .05f : action == coffee ? .46f : 1.f;
    float book = sat(1.f - sq(horizontal / 65) - sq((uv.y - 173) / 61)) * arms;
    float depth = 18 + 26 * cap + 14 * shoulders + 30 * book;
    float sideSpeed = action == cheer ? sat((abs(horizontal) - 56) / 58) : 0;
    float x = horizontal * cosf(angle) + (depth - 17) * sinf(angle);
    float z = p.z * .965f + horizontal * sinf(angle) * sinf(pitch) * (.45f + .35f * sideSpeed);
    return V((x + 208) * resolution / 416, (262 - z) * resolution / 416,
             depth * cosf(angle) - horizontal * sinf(angle));
  };
  auto triangle = [&](vec2 u, vec2 v, vec2 w) {
    V a = point(u), b = point(v), c = point(w);
    vec2 ab(b - a), ac(c - a);
    float det = ab.x * ac.y - ab.y * ac.x;
    if (abs(det) < .001f) return;
    ivec2 start = clamp(ivec2(min(a, min(b, c))), ivec2(0), ivec2(resolution - 1));
    ivec2 end = clamp(ivec2(max(a, max(b, c))), ivec2(0), ivec2(resolution - 1));
    for (int y = start.y; y <= end.y; y++)
      for (int x = start.x; x <= end.x; x++) {
        vec2 d = vec2(x + .5, y + .5) - vec2(a);
        float i = (d.x * ac.y - ac.x * d.y) / det, j = (ab.x * d.y - ab.y * d.x) / det;
        if (i < -.00001 || j < -.00001 || i + j > 1.00001) continue;
        vec2 pos = u + (v - u) * i + (w - u) * j;
        float depth = a.z + (b.z - a.z) * i + (c.z - a.z) * j;
        auto& target = surface[y * resolution + x];
        if (depth > target.depth && source.at(pos.x, pos.y).a > .5f) target = {pos, depth};
      }
  };
  const int hem = action == coffee && m != 2 && m != 5 ? 231 : 218;
  for (int y = 0; y < hem; y += 3)
    for (int x = 0; x < 310; x += 3) {
      vec2 a(x, y), b(x + 3, y), c(x, y + 3), d(x + 3, y + 3);
      triangle(a, b, c);
      triangle(b, c, d);
    }
  return surface;
}

const std::array<float, 5> bearings{47, 86, 111, 133, 176};
const int width = sizePx * bearings.size();
void write(const string& filename, vector<Byte>& image, bool mask) {
  Byte* bytes = nullptr;
  auto length = mask ? WebPEncodeLosslessRGBA(image.data(), width, sizePx, width * 4, &bytes)
                     : WebPEncodeRGBA(image.data(), width, sizePx, width * 4, 89, &bytes);
  FILE* out = fopen(filename.c_str(), "wb");
  if (!out || !length || fwrite(bytes, 1, length, out) != length) throw std::runtime_error(filename);
  fclose(out);
  WebPFree(bytes);
}
void turntable(int model, Pose pose, const string& path, int samples) {
  vertices.clear();
  faces.clear();
  paints.clear();
  loadPose(model, pose);
  auto projected = projectSource();
  legs(model);
  const auto legCount = faces.size();
  head(model, pose);
  body(model, pose);
  auto lower = buildScene(legCount);
  scene = buildScene(faces.size());
  vector<Byte> color(sizePx * width * 4), mask(color.size());
#pragma omp parallel for schedule(dynamic)
  for (int row = 0; row < sizePx; row++)
    for (int view = 0; view < int(bearings.size()); view++) {
      M rotation = rot(Z, bearings[view]);
      V right = rotation * X, eye = rotation * rot(X, 21) * Y, up = rotation * rot(X, 21) * Z;
      for (int col = 0; col < sizePx; col++) {
        int index = 4 * (row * width + view * sizePx + col);
        Seed seed{unsigned(index + 3) * 2654435761u};
        V value(0), mat(0);
        int hits = 0;
        for (int j = 0; j < aa; j++)
          for (int k = 0; k < aa; k++) {
            float sx = (col + (k + .5f) / aa) * 416 / sizePx - 208;
            float sy = 262 - (row + (j + .5f) / aa) * 416 / sizePx;
            V origin = sx * right + sy * up + eye * 580.f;
            if (view == 0) {
              auto sample = projected[(row * aa + j) * resolution + col * aa + k];
              if (sample.depth > -1000) {
                auto uv = sample.uv;
                value += V(source.at(uv.x, uv.y));
                for (int t = 0; t < 3; t++) mat[t] += selectors[t].at(uv.x, uv.y).a;
                hits++;
                continue;
              }
              if (sy > 64) continue;
            }
            RTCRayHit hit{};
            hit.ray = ray(origin, -eye, 1200);
            hit.hit.geomID = RTC_INVALID_GEOMETRY_ID;
            rtcIntersect1(view == 0 ? lower : scene, &hit);
            if (hit.hit.geomID == RTC_INVALID_GEOMETRY_ID) continue;
            auto id = hit.hit.primID;
            auto f = faces[id];
            auto u = hit.hit.u, v = hit.hit.v;
            V n = normalize(vertices[f.x].normal * (1 - u - v) + vertices[f.y].normal * u +
                            vertices[f.z].normal * v);
            Paint paint = paints[id];
            value += shade(origin - hit.ray.tfar * eye, n, paint, eye, right, seed, samples);
            if (paint.part != plain) mat[paint.part - 1] += 1;
            hits++;
          }
        if (hits > 0) {
          for (int c = 0; c < 3; c++) {
            color[index + c] = byte(value[c] / hits);
            mask[index + c] = byte(mat[c] / (aa * aa));
          }
          color[index + 3] = byte(float(hits) / (aa * aa));
        }
        mask[index + 3] = 255;
      }
    }
  string file = path + "/m" + std::to_string(model) + "_" + names[pose];
  write(file + ".webp", color, false);
  write(file + "_tint.webp", mask, true);
  rtcReleaseScene(scene);
  rtcReleaseScene(lower);
  fprintf(stderr, "%s\n", file.c_str());
}
int main(int argc, char** argv) {
  if (argc < 2) {
    fprintf(stderr, "table OUTPUT_DIR [MODEL|-1] [POSE|-1] [SAMPLES]\n");
    return 1;
  }
  int model = argc > 2 ? atoi(argv[2]) : -1, pose = argc > 3 ? atoi(argv[3]) : -1;
  device = rtcNewDevice("threads=2");
  for (int m = 0; m < 6; m++)
    if (model < 0 || m == model)
      for (int p = 0; p < 6; p++)
        if (pose < 0 || p == pose) turntable(m, Pose(p), argv[1], argc > 4 ? atoi(argv[4]) : 14);
  rtcReleaseDevice(device);
}
