# H1.5 WP02 — Verified repository reconciliation

What exists, what descends from what, which branch is authoritative, and what was
merged — before any H1.5 change.

---

## 1. The exact ancestry (measured, not assumed)

```
556e44a7e  H1.3  (mission/h1-3-internal-autonomy-persistence, remote-confirmed)
├── b29bd2d0  H1.4  "Give LÉLU a loopback-only development identity…"      2026-12-02
└── a92d29b3  H1.4A "Give internal autonomy a scoped principal…"           2026-11-30
    └── da22f3f3  H1.5  "Let internal autonomy act inside scoped leases"   2026-11-30
        └── 9fe83cee  H1.5.1 "Prove internal autonomy changes real resources" 2026-11-30
            └── 5aa0c7d1  H1.6 "Let her find, rank and choose…"            2026-12-01
                └── 9a73876d  H1.6 "Close the finding she chose…"          2026-12-01
```

- `git merge-base b29bd2d0 9fe83cee` = **`556e44a7e`**.
- `git rev-list --count b29bd2d0..9fe83cee` = 3; `9fe83cee..b29bd2d0` = 1.

**H1.4 and H1.5/H1.6 are siblings, not ancestors.** H1.4 was never in H1.6's
history; H1.5.1 was never in H1.4's. The premise in the brief — "these commits must
not be assumed to be on the same ancestry" — is confirmed.

There were two parallel H1.4 lines, both from `556e44a7e`:

| Line | Tip | Focus |
| --- | --- | --- |
| H1.4 (`b30da9`) | `b29bd2d0` | loopback development identity + internal engineering loop |
| H1.4A (`mission/h1-4-internal-autonomy-access`) | `a92d29b3` | runtime principal, scoped persistence, leases |

H1.5/H1.5.1 and H1.6 descend from **H1.4A**, not from H1.4.

---

## 2. Which branches are *not* the integration line

Three branches carry "integration" in their name. None of them contains any H-line
work:

| Branch | Tip | Date | Contains H1.3 / H1.4 / H1.5.1 / H1.6 |
| --- | --- | --- | --- |
| `integration/m16-3-wp05-reconciliation` | `85000c80` | 2026-11-27 | no / no / no / no |
| `integration/lelu-master-integration` | `fc0169c2` | 2026-11-15 | no / no / no / no |
| `claude/master-integration` | `fd649b9c` | 2026-11-09 | no / no / no / no |

They are older, unrelated lines. Using any of them as the base would have discarded
the entire H1.3–H1.6 body of work. They were **not** touched.

**The authoritative H-line is `mission/h1-6-autonomous-self-development` at
`9a73876d`**: it contains H1.3, H1.4A, H1.5 and H1.5.1, and it is the newest
(2026-12-01). The only thing it lacks is H1.4 (`b29bd2d0`).

---

## 3. What was done

```
git checkout -b mission/h1-5-authorized-execution 9a73876d
git merge --no-ff b29bd2d0
```

Merge commit **`0ca659cc`**, with both parents preserved:

```
0ca659cc  Reconcile H1.4's internal engineering pathway onto H1.6's autonomous engineering line
├── 9a73876d  H1.6 tip
└── b29bd2d0  H1.4 tip
```

No reset. No force-push. No rebase. No history rewritten. Nothing was overwritten:
the merge is a new commit on a new branch, and every original ref still points where
it did.

### The one conflict

`docs/missions/h1-4/MISSION-H1-4-REPORT.md` was added by **both** lines (add/add).
Both records are real, and deleting either would lose evidence, so both are kept:

- `MISSION-H1-4-REPORT.md` — the `b30da9` line (identity + engineering loop), with a
  note naming the other record;
- `MISSION-H1-4A-REPORT.md` — the original `mission/h1-4-internal-autonomy-access`
  line (principal, leases), with the reciprocal note.

`server.ts` merged automatically and now contains both H1.5's boot installs and H1.4's
self-engineering mount:

```
112: const runtimePersistence = installRuntimePersistence();
119: const autonomousExecution = await installAutonomousExecution();
488: createSelfEngineeringApi({ adapter: createNodeEngineerAdapter("node-server") }).attach(middlewares);
571: const accessGate = createAccessGate(…, { runtime: "node-server" });
```

---

## 4. Capability inventory on the reconciled tree

| Capability | Where it comes from | Present |
| --- | --- | --- |
| Loopback development identity (six conditions) | H1.4 `b29bd2d0` | **yes** |
| Internal engineering loop + isolated copy + approval boundary | H1.4 `b29bd2d0` | **yes** |
| Scoped runtime principal + persistence authority | H1.4A `a92d29b3` | **yes** |
| Phased leases + `OperatorApprovalGate` + execution audit chain | H1.5 `da22f3f3` | **yes** |
| Real-resource mutation proof | H1.5.1 `9fe83cee` | **yes** |
| Autonomous engineering cognition (find/rank/choose improvements) | H1.6 `5aa0c7d1` | **yes** |
| One persistence authority, no second copy | H1.6 `9a73876d` | **yes** |
| Deterministic `project.edit` | — | **no** (see STATUS) |

---

## 5. Verification of the reconciliation itself

| Check | Result |
| --- | --- |
| `tsc -b --force` on the merge | **exit 0** |
| `npm run build` on the merge | **exit 0** (`✓ built in 4.53s`) |
| `node-server` boot on the merge | starts; reports version `0ca659cc` |
| Internal workflow through `node-server` | **21/21 checks** (see [RUNTIME-PARITY.md](RUNTIME-PARITY.md)) |
| Full authoritative suite | recorded in [STATUS.md](STATUS.md) §4 |

---

## 6. What remains un-integrated

- **`project.edit`** exists only as a tool name in October evidence documents; no
  implementation exists on either line. It is not a reconciliation gap — it is a
  missing capability (WP03).
- The three `integration/*` branches remain divergent, older lines. Reconciling them
  is out of scope for H1.5 and was deliberately not attempted: merging an unrelated
  month-old line would risk exactly the overwriting this mission forbids.
