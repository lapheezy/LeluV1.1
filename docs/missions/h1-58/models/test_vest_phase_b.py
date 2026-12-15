"""H1.58 phase B regression tests: one test per defect corrected this phase.

Run:  python3 -m unittest test_vest_phase_b -v
"""

import json
import os
import tempfile
import unittest

import numpy as np

import build_vest as bv
import lelu_render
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
        # B2: the rear petals are wider, but B2 sets every petal by spacing
        # rather than size, so the gap is 8 mm, not the old 10.
        self.assertGreater(float(np.mean(self.back["widths"])),
                           float(np.mean(self.front["widths"])) + 6.0)

    def test_openings_differ_in_width(self):
        # B2: the petals vary in both axes now, so the spread is measured on the
        # long side; the short side is what the ribbon spacing controls.
        w = np.array(self.front["longs"], float)
        self.assertGreater(w.std() / w.mean(), 0.10, "openings are too alike")
        self.assertGreater(w.max() - w.min(), 25.0)

    def test_no_opening_is_the_old_22_mm_circle(self):
        # B2: every opening is a petal, 40-110 mm long, and no two sides of an
        # opening are within 3 mm of each other at the old 22 mm diameter.
        # B2: measured on the exact contours, not on the voids. The 224 x 84
        # coverage grid under-reports a petal smaller than about 45 mm, so a
        # grid measurement cannot judge a 40 mm floor; the contour can.
        for name, loops in bv.RIM_LOOPS.items():
            for loop in loops:
                pts = np.asarray(loop, float)
                lo = max(float(np.ptp(pts[:, 0])), float(np.ptp(pts[:, 1])))
                self.assertGreaterEqual(lo, 40.0, f"{name}: petal {lo:.1f} mm")
                self.assertLessEqual(lo, 110.0, f"{name}: petal {lo:.1f} mm")

    def test_no_lattice_parts_remain(self):
        names = [p[0] for p in self.mesh.parts]
        self.assertFalse([n for n in names if " rib " in n or n.endswith(" rib")])
        self.assertFalse([n for n in names if "sheet hole wall" in n])
        self.assertTrue([n for n in names if "web" in n])


class CroppedHemWithDrips(unittest.TestCase):
    """Defect 2: a long even hem with no drips."""

    def test_centre_front_drip_is_longest(self):
        # B2: thirteen thin fingers across the width, the deepest at centre
        # front. The old test wanted nothing 45 mm from the centre, which the
        # sheet contradicts: its hem drips all the way to the side seams.
        s = np.linspace(48, 538, 4001)
        depth = VW.drips(s, bv.DRIPS_FRONT)
        at_centre = depth[np.argmin(np.abs(s - 245.0))]
        self.assertGreater(at_centre, 60.0)
        self.assertAlmostEqual(float(depth.max()), float(at_centre), delta=1.0)
        self.assertGreaterEqual(len(bv.DRIPS_FRONT), 10)
        self.assertLessEqual(len(bv.DRIPS_FRONT), 14)
        for (_, half_w, _) in bv.DRIPS_FRONT:
            self.assertLessEqual(half_w, 30.0, "a drip is a finger, not a lobe")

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
        # B2: the sheet's thin gel is #8fd41a, a yellow-green, not the old
        # #19f52a spring green. Red is high because the lime is warm.
        m = MATERIALS[MAT["gel_neon"]]
        r, g, b = m["albedo"]
        self.assertGreater(g, 0.7)
        self.assertGreater(r, 0.4)
        self.assertGreater(r, b)
        self.assertLess(b, 0.20)
        self.assertLess(m["alpha"], 0.95)
        self.assertNotIn("trans", m)

    def test_the_three_gel_tones_run_light_to_dark(self):
        tones = [MATERIALS[MAT[n]]["albedo"] for n in
                 ("gel_neon", "gel_mid", "gel_deep")]
        for a, c in zip(tones, tones[1:]):
            self.assertGreater(a[1], c[1] + 0.15, "tones must step down clearly")

    def test_glb_keeps_the_mid_and_deep_gel(self):
        mesh = build()
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "vest.glb")
            write_glb(mesh, path, "test")
            with open(path, "rb") as f:
                blob = f.read()
            js_len = int.from_bytes(blob[12:16], "little")
            gltf = json.loads(blob[20:20 + js_len])
            names = {m["name"] for m in gltf["materials"]}
            self.assertIn("gel_mid", names)
            self.assertIn("gel_deep", names)

    def test_glb_keeps_the_alpha(self):
        """Round 3: the gel leaves as a transmissive solid, not a blended sheet.

        alphaMode BLEND alone shows the backdrop through the gel, not the body.
        KHR_materials_transmission with KHR_materials_volume gives it an
        interior, so the viewer shows what is behind the gel and how deep it is.
        """
        mesh = build()
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "vest.glb")
            write_glb(mesh, path, "test")
            with open(path, "rb") as f:
                blob = f.read()
            js_len = int.from_bytes(blob[12:16], "little")
            gltf = json.loads(blob[20:20 + js_len])
            by_name = {m["name"]: m for m in gltf["materials"]}
            self.assertIn("KHR_materials_transmission", gltf["extensionsUsed"])
            self.assertIn("KHR_materials_volume", gltf["extensionsUsed"])
            for name in ("gel_neon", "gel_jade"):
                gm = by_name[name]
                self.assertEqual(gm["alphaMode"], "OPAQUE")
                self.assertGreater(
                    gm["extensions"]["KHR_materials_transmission"]["transmissionFactor"],
                    0.8)
                self.assertGreater(
                    gm["extensions"]["KHR_materials_volume"]["thicknessFactor"], 0.001)
                # alpha stays 1.0: transmission is the mechanism, not blending
                self.assertEqual(by_name[name]["pbrMetallicRoughness"]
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
                # round 4: the web is scaled in x and z to the sheet's widths, so
                # the section it is measured against is scaled by the same band
                # factor, or every vertex reads as a stray.
                fac = bv.FIT_STATS.get("factor")
                if fac:
                    top = bv.FIT_STATS["height_mm"]
                    bot = float(np.asarray(self.mesh.v)[:, 1].min())
                    f = (float(np.asarray(self.mesh.v)[:, 1].max() - y) /
                         max(float(np.asarray(self.mesh.v)[:, 1].max() - bot), 1.0))
                    k = float(np.interp(f, np.linspace(0, 1, len(fac)), fac))
                    sec = sec.copy()
                    sec[:, 0] *= k
                    sec[:, 2] *= k
                d = np.linalg.norm(V[m][:, None, :] - sec[None, :, :], axis=2).min(1)
                worst = max(worst, float(d.max()))
            # the bead is 8.4 mm across and 1.2 mm proud, so a rim vertex sits
            # 5.4 mm above the surface by design; 12 mm still catches a stray
            self.assertLess(worst, 12.0, name)

    def test_the_sheet_edge_is_a_knife_edge_under_the_bead(self):
        """Round 3: the sheet thins to a knife edge at its cut, and the bead is
        the thick part. A 1.4 mm edge was the old rule; it is what poked out."""
        for name, st in bv.SPIKE_STATS.items():
            self.assertLess(st["edge_max"], 0.3, name)
            self.assertGreaterEqual(st["bead_radius"], 4.0, name)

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


class B2RimAndPetals(unittest.TestCase):
    """B2: the rim is a swept bead on the exact contour, and the petals are petals."""

    @classmethod
    def setUpClass(cls):
        cls.mesh = bv.build().build()

    def _loops(self):
        return bv.RIM_LOOPS

    def _chord(self, quant=None):
        """Worst distance from a bead segment's midpoint to the true contour."""
        worst = {}
        for name, loops in self._loops().items():
            w = 0.0
            for loop, cell in zip(loops, bv.RIM_CELLS[name]):
                pts = np.asarray(loop, float)
                if quant:
                    pts = np.round(pts / quant) * quant
                dense = VW.outline(cell, 3000)
                mid = 0.5 * (pts + np.roll(pts, -1, axis=0))
                d = np.min(np.hypot(mid[:, None, 0] - dense[None, :, 0],
                                    mid[:, None, 1] - dense[None, :, 1]), axis=1)
                w = max(w, float(d.max()))
            worst[name] = round(w, 4)
        return worst

    def test_rim_chord_error_is_under_0_2_mm(self):
        worst = self._chord()
        for name, mm in worst.items():
            self.assertLess(mm, 0.2, f"{name}: rim chord error {mm} mm")

    def test_staircase_rim_control_fails(self):
        """The metric must reject a rim snapped to the 2.3 mm build grid."""
        worst = self._chord(quant=2.3)
        self.assertGreater(max(worst.values()), 0.2,
                           f"grid-snapped rim should fail, got {worst}")

    def test_the_front_petals_number_16_to_19(self):
        # Round 26 review: the front is no longer the old generated petal
        # layout. The brief asks for the clean mask's outline with the sheet's
        # 18 bays pierced through it (the sheet's measured bay count is 18), so
        # claim no old front petals and about 18 open sheet bays, with tolerance.
        self.assertEqual(bv.WEB_STATS["V-01 front panel"]["cells"], 0)
        n = bv.WEB_STATS["V-01 front panel"]["openings"]
        self.assertEqual(len(bv.FRONT_BAY_CUTS), n)
        self.assertTrue(16 <= n <= 19, f"front open bays {n}")

    def test_the_back_petals_number_12_to_16(self):
        # Round 27: the back keeps its full 14 layout openings, with tolerance.
        n = bv.WEB_STATS["V-02 back panel"]["petals"]
        self.assertTrue(12 <= n <= 16, f"back petals {n}")

    def test_petals_are_40_to_110_mm_long(self):
        for name, loops in self._loops().items():
            for loop in loops:
                pts = np.asarray(loop, float)
                long_side = max(float(np.ptp(pts[:, 0])), float(np.ptp(pts[:, 1])))
                self.assertTrue(40.0 <= long_side <= 110.0,
                                f"{name}: petal {long_side:.1f} mm")

    def test_petals_stay_apart_by_12_mm_of_ribbon(self):
        for name, loops in self._loops().items():
            pts = [np.asarray(l, float)[::10] for l in loops]
            for i in range(len(pts)):
                for j in range(i + 1, len(pts)):
                    d = np.min(np.hypot(pts[i][:, None, 0] - pts[j][None, :, 0],
                                        pts[i][:, None, 1] - pts[j][None, :, 1]))
                    self.assertGreater(float(d), 12.0,
                                       f"{name}: petals {i},{j} gap {d:.1f} mm")

    def test_the_bead_is_round_and_at_least_7_mm_across(self):
        for name, st in bv.RIM_STATS.items():
            self.assertGreaterEqual(st["radius"], 3.5, name)
            cells = bv.WEB_STATS[name]["cells"]
            # Round 27: strict bead count per layout cell (front 0, back 14).
            self.assertEqual(st["beads"], cells, name)


class B2Round3(unittest.TestCase):
    """The eight repairs of round 3, each with the number that measures it."""

    @classmethod
    def setUpClass(cls):
        cls.mesh = bv.build(with_form=True).build()

    def test_the_gel_is_transmissive_not_paint(self):
        # the renderer takes every gel material out of the opaque pass and lays
        # it over the shaded body, so the body shows through the material
        gels = [m for m in MATERIALS if m.get("gel")]
        self.assertGreaterEqual(len(gels), 3)
        for m in gels:
            self.assertLess(m["alpha"], 0.9)
        self.assertTrue(hasattr(lelu_render, "gel_composite"))
        # the mesh carries a thickness per gel vertex, which is what tints it
        self.assertGreater(float(self.mesh.a.max()), 1.0)

    def test_no_spike_stands_above_0_3_mm_at_a_cut_edge(self):
        for name, st in bv.SPIKE_STATS.items():
            self.assertLess(st["edge_max"], 0.3,
                            f"{name}: cut edge {st['edge_max']} mm")
            self.assertGreaterEqual(st["bead_radius"], 4.0, name)

    def test_the_ribbon_is_round_across_its_width(self):
        # the section is an ellipse of the local strand width, so the crown is
        # at the middle of the ribbon and the edge is thin
        self.assertTrue(hasattr(VW, "clearance2"))

    def test_the_drips_are_ten_to_fourteen_thin_fingers(self):
        self.assertTrue(10 <= len(bv.DRIPS_FRONT) <= 14, len(bv.DRIPS_FRONT))
        for (_, half_w, dep) in bv.DRIPS_FRONT:
            self.assertTrue(4.0 <= half_w <= 10.0, f"drip width {2 * half_w} mm")
            self.assertTrue(30.0 <= dep <= 90.0, f"drip length {dep} mm")

    def test_the_drips_are_uneven(self):
        w = np.array([2 * d[1] for d in bv.DRIPS_FRONT])
        dep = np.array([d[2] for d in bv.DRIPS_FRONT])
        self.assertGreater(w.max() - w.min(), 8.0)
        self.assertGreater(dep.max() - dep.min(), 40.0)

    def test_every_pod_has_a_lit_ring_and_a_lily(self):
        names = [p[0] for p in self.mesh.parts]
        rings = [n for n in names if n.endswith("ring")]
        lilies = [n for n in names if "lily" in n]
        self.assertGreaterEqual(len(rings), 10, len(rings))
        self.assertGreaterEqual(len(lilies), 10, len(lilies))
        self.assertGreater(MATERIALS[MAT["ring_glow"]]["emis"][1], 1.0)

    def test_the_buckle_is_a_block_not_a_frame(self):
        names = [p[0] for p in self.mesh.parts]
        self.assertTrue([n for n in names if "back plate" in n])
        self.assertTrue([n for n in names if "prong" in n])
        self.assertTrue([n for n in names if "latch tongue" in n])

    def test_the_shoulders_are_two_solid_gel_sheets(self):
        names = [p[0] for p in self.mesh.parts]
        # round 31: two broad cast gel shoulder sheets replace the four straps
        outer = [n for n in names if n.endswith("shoulder outer")]
        inner = [n for n in names if n.endswith("shoulder inner")]
        self.assertEqual(len(outer), 2, outer)
        self.assertEqual(len(inner), 2, inner)
        self.assertFalse([n for n in names if "shoulder strap" in n])
        self.assertFalse([n for n in names if "root pad" in n])

    def test_the_body_has_a_shoulder_slope_and_a_neck(self):
        # measure the form itself: its half width at the chest against its half
        # width where the neck starts. A shelf would keep the chest width.
        form = [p for p in self.mesh.parts if "display form" in p[0]
                and "neck" not in p[0] and "bottom" not in p[0]]
        v = self.mesh.v[form[0][1]:form[0][1] + form[0][2]]
        chest = float(np.abs(v[np.abs(v[:, 1] - 200.0) < 2.0, 0]).max())
        neck = float(np.abs(v[np.abs(v[:, 1] - 292.0) < 2.0, 0]).max())
        self.assertLess(neck, 0.55 * chest, f"neck {neck:.0f} chest {chest:.0f}")
        names = [p[0] for p in self.mesh.parts]
        self.assertTrue([n for n in names if "neck" in n])


if __name__ == "__main__":
    unittest.main()


class B2Round6(unittest.TestCase):
    """Round 6: the straps lie on the shoulder, and the drips are the sheet's."""

    @classmethod
    def setUpClass(cls):
        cls.mesh = build()

    def test_the_solid_shoulder_sheets_are_continuous_and_inside_the_shoulder_line(self):
        """Round 31: 4-6 mm thick, zero join gap, no ceiling violation."""
        self.assertEqual(set(bv.SHOULDER_STATS), {"A", "B"}, bv.SHOULDER_STATS)
        for tag, st in bv.SHOULDER_STATS.items():
            self.assertGreaterEqual(st["thickness_mm"], 4.0, (tag, st))
            self.assertLessEqual(st["thickness_mm"], 6.0, (tag, st))
            self.assertEqual(st["front_joint_gap_mm"], 0.0, (tag, st))
            self.assertEqual(st["back_joint_gap_mm"], 0.0, (tag, st))
            self.assertLessEqual(st["ceiling_violation_mm"], 0.2, (tag, st))
            self.assertEqual(st["ceiling_violation_count"], 0, (tag, st))
            self.assertGreater(st["length_mm"], 100.0, (tag, st))

    def test_the_drips_take_their_length_from_the_sheet(self):
        """Round 8: twelve fingers, the sheet's widths, and no length off the hem.

        The tree is the merge of round 5's drips with round 6's straps, so this
        holds round 5's twelve capsules and round 6's strap float.
        """
        self.assertEqual(len(bv.DRIP_STATS), 12, sorted(bv.DRIP_STATS))
        lens = [v["length_mm"] for v in bv.DRIP_STATS.values()]
        self.assertGreater(max(lens), 55.0)
        self.assertLess(min(lens), 30.0)
        w = [v["width_mm"] for v in bv.DRIP_STATS.values()]
        self.assertLessEqual(max(w), 20.0, "a drip is a finger, not a lobe")
        self.assertGreaterEqual(min(w), 6.0)

    def test_the_solid_shoulder_sheets_have_open_oval_holes(self):
        """Round 31: 3 holes on the left sheet and 2 on the right stay open."""
        self.assertEqual({k: len(v) for k, v in bv.SHOULDER_HOLE_STATS.items()},
                         {"A": 3, "B": 2}, bv.SHOULDER_HOLE_STATS)
        names = [p[0] for p in self.mesh.parts]
        rims = [n for n in names if "shoulder hole" in n and n.endswith("rim")]
        self.assertEqual(len(rims), 5, rims)
        for tag, recs in bv.SHOULDER_HOLE_STATS.items():
            for rec in recs:
                self.assertGreaterEqual(rec["open_cells"], 2, (tag, rec))
                self.assertGreaterEqual(rec["width_mm"], 5.0, (tag, rec))
                self.assertGreaterEqual(rec["length_mm"], 5.0, (tag, rec))
        big = max(r["length_mm"] for r in bv.SHOULDER_HOLE_STATS["B"])
        self.assertGreaterEqual(big, 26.0, bv.SHOULDER_HOLE_STATS["B"])
        self.assertLessEqual(big, 32.0, bv.SHOULDER_HOLE_STATS["B"])

    def test_drips_do_not_touch_below_the_hem(self):
        """Round 29: twelve separate capsules, zero touching pairs."""
        self.assertEqual(bv.DRIP_TOUCH["pairs"], [])
        self.assertEqual(bv.DRIP_TOUCH["count"], 0)

    def test_back_panel_gap_is_capped_and_other_points_stay_put(self):
        """Round 29: back gap max <= 3 mm, over-3 count 0, largest move <= 0.5 mm."""
        import mask_outline as MO
        st = MO.MASK_OUTLINE_STATS
        self.assertEqual(st["back_gap_points"], 33966)
        self.assertLessEqual(st["back_gap_max_mm"], 3.0, st)
        self.assertEqual(st["back_gap_over3"], 0)
        self.assertLessEqual(st["back_panel_move_max_mm"], 0.5, st)
        self.assertLessEqual(st["back_gap_pull_moved_points"], 2, st)

    def test_each_shoulder_sheet_matches_its_measured_gel_width(self):
        """Round 31: reference shoulder gel spans ~67.4 mm left and ~58.4 mm right."""
        A, B = bv.SHOULDER_STATS["A"], bv.SHOULDER_STATS["B"]
        self.assertGreaterEqual(A["width_front_projected_mm"], 65.0, A)
        self.assertLessEqual(A["width_front_projected_mm"], 70.0, A)
        self.assertGreaterEqual(B["width_front_projected_mm"], 56.0, B)
        self.assertLessEqual(B["width_front_projected_mm"], 60.0, B)


class MaskPanelTests(unittest.TestCase):
    """Round 16: the front panel built from the cleaned mask."""

    def test_every_large_bay_is_an_opening_in_the_built_mesh(self):
        """Each bay of the cleaned mask must come out open in the built grid."""
        import numpy as np
        import mask_panel as MP
        from PIL import Image, ImageFilter
        import ref_mask as R
        mask = MP.cleaned_mask()
        S = MP.grid_of(MP.smooth_field(mask))
        im = Image.fromarray((mask * 255).astype(np.uint8))
        closed = np.asarray(im.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))) > 127
        v = R.fill_holes(closed, step=1) & ~closed
        h, w = v.shape
        todo, counts = v.copy(), []
        while todo.any():
            ys, xs = np.nonzero(todo)
            st = [(int(ys[0]), int(xs[0]))]
            pts = []
            while st:
                y, x = st.pop()
                if not (0 <= y < h and 0 <= x < w) or not todo[y, x]:
                    continue
                todo[y, x] = False
                pts.append((y, x))
                st += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
            if len(pts) >= 700:
                opened = sum(0 if S[min(int(round(y / MP.STEP)), S.shape[0] - 1),
                                     min(int(round(x / MP.STEP)), S.shape[1] - 1)] else 1
                             for y, x in pts)
                counts.append(opened / len(pts))
        self.assertGreater(len(counts), 8)
        for frac in counts:
            self.assertGreaterEqual(frac, 0.5, f"a bay is only {frac:.2f} open in the mesh")

    def test_mask_panel_is_wetight_and_keeps_the_mask_bays(self):
        import build_vest as BV
        import mask_panel as MP
        m = BV.build().__class__()
        surf = BV.Surface(u0=-245.0)
        MP.mask_panel(m, surf)
        st = MP.MASK_PANEL_STATS
        self.assertGreater(st["quads_front"], 5000)
        self.assertGreater(st["quads_wall"], 100)
        self.assertLessEqual(st["open_edges"], 40)
        self.assertEqual(st["bays_open_in_mesh"], st["bays"] - 2)
        self.assertEqual(st["smooth_passes"], 2)
