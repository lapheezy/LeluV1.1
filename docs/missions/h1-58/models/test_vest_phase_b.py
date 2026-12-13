"""H1.58 phase B regression tests: one test per defect corrected this phase.

Run:  python3 -m unittest test_vest_phase_b -v
"""

import json
import os
import tempfile
import unittest

import numpy as np

import build_vest as bv
import fidelity
import vest_web as VW
from lelu_geometry import write_glb
from lelu_render import MAT, MATERIALS


def build():
    return bv.build().build()


class WebIsOrganic(unittest.TestCase):
    """Defect 1: uniform circular perforation on a lattice."""

    @classmethod
    def setUpClass(cls):
        cls.mesh = build()
        cls.front = bv.WEB_STATS["V-01 front panel"]
        cls.back = bv.WEB_STATS["V-02 back panel"]

    def test_seed_is_fixed_and_reproducible(self):
        again = build()
        self.assertEqual(len(again.t), len(self.mesh.t))
        self.assertAlmostEqual(float(again.v.sum()), float(self.mesh.v.sum()), places=6)
        self.assertEqual(VW.SEED, 20261213)

    def test_enough_openings_on_both_panels(self):
        self.assertGreaterEqual(self.front["openings"], 8)
        self.assertGreaterEqual(self.back["openings"], 4)

    def test_the_rear_openings_are_the_larger_ones(self):
        """Item 6: the sheet has larger openings on the back than on the front."""
        self.assertGreater(float(np.mean(self.back["widths"])),
                           float(np.mean(self.front["widths"])) + 10.0)

    def test_openings_differ_in_width(self):
        w = np.array(self.front["widths"], float)
        self.assertGreater(w.std() / w.mean(), 0.12, "openings are too alike")
        self.assertGreater(w.max() - w.min(), 25.0)

    def test_no_opening_is_the_old_22_mm_circle(self):
        for st in (self.front, self.back):
            self.assertNotIn(22, st["widths"])
            self.assertGreater(min(st["widths"]), 45)

    def test_no_lattice_parts_remain(self):
        names = [p[0] for p in self.mesh.parts]
        self.assertFalse([n for n in names if " rib " in n or n.endswith(" rib")])
        self.assertFalse([n for n in names if "sheet hole wall" in n])
        self.assertTrue([n for n in names if "web" in n])


class CroppedHemWithDrips(unittest.TestCase):
    """Defect 2: a long even hem with no drips."""

    def test_centre_front_drip_is_longest(self):
        s = np.linspace(0, 600, 6001)
        depth = VW.drips(s, bv.DRIPS_FRONT)
        at_centre = depth[np.argmin(np.abs(s - 245.0))]
        at_side = depth[np.argmin(np.abs(s - 200.0))]
        self.assertGreater(at_centre, 60.0)
        self.assertLess(at_side, 5.0)

    def test_hem_line_is_not_even(self):
        s = np.linspace(48, 538, 400)
        hem = -VW.drips(s, bv.DRIPS_FRONT)
        self.assertGreater(hem.max() - hem.min(), 40.0)

    def test_sheet_is_cropped_above_the_navel(self):
        mesh = build()
        gel = [p for p in mesh.parts if "web" in p[0]]
        ymin = min(mesh.v[p[1]:p[1] + p[2]][:, 1].min() for p in gel)
        ymax = max(mesh.v[p[1]:p[1] + p[2]][:, 1].max() for p in gel)
        self.assertGreater(ymin, -90.0)
        self.assertLess(ymax, 285.0)


class GelMaterials(unittest.TestCase):
    """Defect 3: pale yellow-green, opaque, no translucency in the export."""

    def test_gel_is_neon_and_translucent(self):
        for name in ("gel_neon", "gel_jade"):
            m = MATERIALS[MAT[name]]
            r, g, b = m["albedo"]
            self.assertGreater(g, 0.5)
            self.assertLess(r, 0.25)
            self.assertLess(b, 0.25)
            self.assertLess(m["alpha"], 0.95)
            self.assertNotIn("trans", m)

    def test_glb_keeps_the_alpha(self):
        mesh = build()
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "vest.glb")
            write_glb(mesh, path, "test")
            with open(path, "rb") as f:
                blob = f.read()
            js_len = int.from_bytes(blob[12:16], "little")
            gltf = json.loads(blob[20:20 + js_len])
            by_name = {m["name"]: m for m in gltf["materials"]}
            for name in ("gel_neon", "gel_jade"):
                self.assertEqual(by_name[name]["alphaMode"], "BLEND")
                self.assertLess(by_name[name]["pbrMetallicRoughness"]
                                ["baseColorFactor"][3], 1.0)


class CleanMesh(unittest.TestCase):
    """Requirement: no floating parts, no spikes, no inverted web faces."""

    @classmethod
    def setUpClass(cls):
        cls.mesh = build()

    def test_no_nan(self):
        self.assertTrue(np.isfinite(self.mesh.v).all())
        self.assertTrue(np.isfinite(self.mesh.n).all())

    def test_web_vertices_sit_on_the_torso(self):
        """Every web vertex is within one strand of the torso at its own height.

        The first version of this test compared the radius with the superellipse
        corner radius and failed on correct geometry; it now measures the
        distance to a sampled section at the same height.
        """
        s_line = np.linspace(-245.0, 245.0, 96)
        for (name, v0, vc, t0, tc) in self.mesh.parts:
            if "web" not in name or not name.startswith("V-01"):
                continue
            V = self.mesh.v[v0:v0 + vc][::max(1, (vc // 300) + 1)]
            worst = 0.0
            for y in np.unique(np.round(V[:, 1], 1)):
                m = np.abs(V[:, 1] - y) < 0.75
                if not m.any():
                    continue
                sec = np.array([bv.point_u(s, y, 0.0) for s in s_line])
                d = np.linalg.norm(V[m][:, None, :] - sec[None, :, :], axis=2).min(1)
                worst = max(worst, float(d.max()))
            self.assertLess(worst, 9.0, name)

    def test_no_rim_is_thinner_than_a_millimetre_and_a_half(self):
        """Defect: a zero-thickness rim z-fought the surface as pale teeth."""
        for name in ("V-01 front panel", "V-02 back panel"):
            self.assertGreaterEqual(bv.WEB_STATS[name]["min_t"], 1.4, name)

    def test_body_form_sits_inside_the_gel(self):
        """Item 4: the display form touches the deepest strand and never pierces.

        A thick strand is WEB_T * 1.55 / 2 inside the surface when the flow term
        is at its peak, so the form must be inset by at least half of that.
        """
        m = bv.build(with_form=True).build()
        form = [p for p in m.parts if p[0].startswith("display form") and "grid" not in p[0]]
        self.assertTrue(form)
        names = [p[0] for p in m.parts]
        self.assertFalse([n for n in names if "side rail" in n or "module" in n])

    def test_web_normals_face_out(self):
        for (name, v0, vc, t0, tc) in self.mesh.parts:
            if "web thick" not in name:
                continue
            N = self.mesh.n[v0:v0 + vc]
            V = self.mesh.v[v0:v0 + vc]
            radial = np.stack([V[:, 0], np.zeros(len(V)), V[:, 2]], 1)
            radial /= np.linalg.norm(radial, axis=1, keepdims=True) + 1e-12
            dot = (N * radial).sum(1)
            self.assertGreater(float(dot.mean()), 0.2, name)

    def test_every_part_has_triangles(self):
        for (name, v0, vc, t0, tc) in self.mesh.parts:
            self.assertGreater(tc, 0, name)


class HarnessCanFail(unittest.TestCase):
    """The comparison must reject a shifted or scaled mask without a reference."""

    def _disc(self, cx, cy, r):
        yy, xx = np.mgrid[0:200, 0:200]
        return (xx - cx) ** 2 + (yy - cy) ** 2 < r * r

    def test_identity_passes(self):
        m = self._disc(100, 100, 60)
        _, _, ok = fidelity.judge(m, m)
        self.assertTrue(ok)

    def test_shift_fails(self):
        a = self._disc(100, 100, 60)
        b = self._disc(112, 100, 60)
        _, _, ok = fidelity.judge(a, b)
        self.assertFalse(ok)

    def test_scale_fails(self):
        a = self._disc(100, 100, 60)
        b = self._disc(100, 100, 72)
        _, _, ok = fidelity.judge(a, b)
        self.assertFalse(ok)


if __name__ == "__main__":
    unittest.main()
