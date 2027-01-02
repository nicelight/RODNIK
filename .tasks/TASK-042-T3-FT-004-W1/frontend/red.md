# FT-004 AC-002 frontend RED, baseline e2b88fe
Production UI unchanged, test fixture added. `npm run build:stage` succeeded. Default Playwright invocation first failed during infrastructure setup (missing bundled chromium_headless_shell-1234); not counted as RED. System Chromium headless 156 was extracted to local tooling, isolated untracked config /tmp/borey-playwright.config.ts set use.launchOptions.executablePath. Command from frontend:
`npx playwright test --config=/tmp/borey-playwright.config.ts kinship-path.spec.ts --reporter=list --workers=1 --timeout=12000 --grep 'конкретную предположительную'`
Actual 1 failed (5.6s), page opened and Марьям selected; expectation at line 50:
Locator: getByRole('region', { name: 'Объяснение родства' })
Expected substring: "Бабушка"
Timeout: 5000ms
Error: element(s) not found.
No production frontend changes preceded this result.

Directed supplementary test `npx vitest run src/tree/useKinshipPath.test.ts` exited 1 at missing module './useKinshipPath' (0 executed), only absence observation. The equivalent five stale response cases run on GREEN.
