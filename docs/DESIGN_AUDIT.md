# Fantasy Chronicle — Design Audit (through v0.7)

This audit compares the original game design with the implementation carried through v0.7.

## Previously implemented core systems

- Eight kingdoms with frontier-only foreign wars.
- 192 persistent families with changing social categories and civil-war factions.
- Ruling houses, succession, heirs and permanent ruler lineage.
- 32 permanent schools with five-year student careers.
- Eight permanent Good/Evil × Fire/Water/Plant/Air guilds.
- Inverse-power Guild Selection and ten-fighter roster caps.
- Current fighter Power versus uncapped lifetime Fame.
- Kingdom Championships, World Juniors and Grand Convergence with permanent tournament history.
- Persistent contracts, Grand Contract, injuries, deaths and named artifacts.
- Guild annual Prestige and year-by-year campaign history.
- Year-End / off-season review with retirements, deaths, spawns and next draft.
- Local IndexedDB save slots and deterministic world seeds.

## Missing or underexposed concepts found in the audit

### 1. Fighter development archetypes — BUILT v0.6
Each fighter now receives a permanent career-development path at spawn:

- **Young Warrior** — almost peak strength when leaving school, very early prime, earlier decline.
- **Wise Learner** — weak graduate relative to ceiling, improves through experience and peaks around 30–32.
- **Steady Hand** — conventional mid-20s peak and gradual decline.
- **Late Bloomer** — long development, early-30s peak and later retirement.
- **Long Prime** — reaches peak in the mid-20s and stays close to it for several seasons.

The path controls yearly natural Power, expected retirement age and the visible Power-by-age career curve. It is stored permanently so a career can be understood historically rather than reconstructed from a current rating.

### 2. Fighter rivalries — BUILT v0.6
The original design called for meaningful rather than exhaustive rivalries. Fighter profiles now derive and display the strongest career rivalries from repeated tournament meetings and finals, including head-to-head record, meetings, finals and last meeting year.

### 3. Hall of Legends — BUILT v0.6
Retired or fallen fighters with exceptional careers can now be inducted into a permanent Hall of Legends. Legacy weighs lifetime Fame, elite tournament success, difficult contracts, war honors, victories and artifacts. The Hall has a dedicated History view.

### 4. Farewell seasons — BUILT v0.6
Approaching retirement can now produce an explicit farewell-season announcement at the start of the year. This is stored on the fighter and becomes part of the year's narrative before retirement is resolved.

### 5. Family relationships — BUILT v0.6
Families now store direct inter-house relations from -100 to +100. These relations influence civil-war allegiance and change after a civil war depending on which side each family supported. Family profiles expose allies and rivals.

### 6. School Chronicle depth — BUILT v0.6
Schools now keep permanent annual records rather than only current Prestige: yearly Prestige and change, best student, graduates, Guild Selection picks, Junior champion and World champion. School profiles now have Overview, Students, Alumni, History and Records tabs.

### 7. Visual heraldry — BUILT v0.6
The world now has fixed visual identity assets:

- eight kingdom flags;
- 192 family crests;
- 32 school badges;
- expanded kingdom-specific fixed hero portrait pools.

All are files in `public/assets` and are referenced by entity records rather than created procedurally in the browser.

## Intentionally lightweight / future candidates

The original design described marriage as optional. A full marriage and genealogy simulator is intentionally **not** added because it would move the game toward dynasty micromanagement rather than Chronicle simulation. The current family leader/heir/ruler lineage system preserves the intended rise-and-fall stories without tracking every relative.

Likewise, artifacts currently remain attached to their historical holder. Returning relics to guild vaults after retirement/death could be a future mythology pass, but is not required by the core design.

## Chronicle rule

When adding future systems, prefer anything that creates a permanent historical question the player can answer later:

- Who was strongest that year?
- Who won three championships in a row?
- Which school produced the most Legends?
- Which family rose from Common to Ruling?
- Which fighter completed the most contracts?
- Which guild had the greatest era?
- Which rivals met most often?

If a simulation result cannot later be discovered in an entity history, record table or annual Chronicle, it is probably underexposed.

### 8. Institution-level all-time records — BUILT v0.6
The original design also called for history beyond individual fighters. Rankings & Records now includes a dedicated Houses / Schools / Kingdoms view covering family Reputation and royal years, Legend production, school Prestige and champion production, kingdom dynasties, wars and native World Champions.

---

## v0.7 combat / contract / world-power audit

### 9. Turn-based combat — BUILT v0.7
The prior showcase engine explained outcomes but did not make fighter attributes tangible enough. Combat now has real turns, HP, healing, speed-based extra actions, heavy attacks, criticals and stat/discipline/element modifiers. Every tournament fight stores its full turn history so the result remains reviewable after the event.

### 10. Objective-specific contracts — BUILT v0.7
Contracts now resolve through four distinct objective engines: Combat, Exploration, Heist and Rescue. Each stores per-turn objective percentage, contributing heroes, party HP and relevant threat state. The same underlying objective language is used by the Grand Contract, keeping ordinary guild adventures and the year-end finale mechanically coherent.

### 11. Guild relic economy — BUILT v0.7
The design now includes twenty Minor and three Major guild-owned relics. A Relic Challenge season allows a guild to challenge another in a four-versus-four battle. Relic ownership is historical and transferable. A guild holding all three Major Relics becomes the Soul Guild and receives maximum effective combat attributes plus strong HP, damage and contract bonuses until it loses a Major Relic.

### 12. Disputed-province international wars — BUILT v0.7
Foreign wars now have a persistent territorial consequence without allowing kingdoms to disappear. Core provinces are permanent; the world has sixteen land and sixteen sea disputed provinces, initially split two-and-two per kingdom. Wars transfer only disputed provinces. Kingdoms holding 8+ become High Kingdoms and those holding 17+ become Empires, with title changes permanently recorded.

### 13. Combat information rule — BUILT v0.7
A showcase should not rely on flavor prose to explain an outcome. The user can now answer concrete questions from the replay itself: who attacked, how much damage was dealt, who healed, who acted twice, what each fighter's HP became, which hero advanced a contract objective, how much progress remained, and which turn decided the event.
