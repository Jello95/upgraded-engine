# Basepath · Preservation Underwriting Pro

A standalone, browser-based prototype for NYC multifamily preservation finance. Its navy/teal workspace styling borrows from Basepath (https://www.getbasepath.fyi). It is not affiliated with HPD or CPC.

## Quick start on Mac or Windows

1. Unzip this package.
2. Open the `app/index.html` file in a modern browser. No server, npm install, API key, database, or account is required. The browser may restrict local storage for file URLs; for reliable storage, serve the folder locally.
3. For a local server, run the command from the unzipped folder (Python 3):
   ```bash
   python3 -m http.server 8000 --directory app
   ```
   Open http://localhost:8000 in your browser.
4. The fictional Maple & Juniper demo opens with two buildings, 78 units, near-term rehabilitation costs, and both bank debt and City Capital. The demo also has an itemized development budget and a 40-year mortgage and cash flow projection. Click **New model** for a blank scenario. Click **Reset demo** to restore the example.

## Deploy to Microsoft Azure Static Web Apps

The app is already built as static HTML/CSS/JavaScript; deploy only the **app/** directory. There is no backend, cloud database, or paid AI service. This source ZIP is not an Azure App Service ZIP deployment package.

### GitHub + Azure Portal

1. Create a new GitHub repository (private is recommended). Upload the **contents** of the unzipped folder: `app/`, `tests/`, `.github/`, and this README. Enable display of hidden files if needed.
2. In Azure Portal, create a **Static Web App**. Choose the plan appropriate for your use. Select GitHub and the repository's main branch.
3. Use the **Custom** build preset: app location `app`, API location blank, output location blank. The portal may create a generated workflow in your repo.
4. Use **one** deployment workflow only. Either:
   - Use the included `.github/workflows/azure-static-web-apps.yml`, remove the duplicated Azure-generated workflow if one exists, and add a GitHub Actions repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN` using the deployment token from Static Web App > Manage deployment token; or
   - Keep the generated workflow and remove the included workflow; in the generated workflow's Azure deploy step, set `app_location: app`, `api_location: ""`, `output_location: ""` and `skip_app_build: true`. Keep its generated deployment-token secret reference unchanged.
5. Push to main or run the workflow manually. The deployed site URL appears on Azure's Overview page.
6. The app does not require or implement Azure sign-in. Test with fictional data first. For secure multi-user deployment, add appropriate authentication and authorized server-side storage before handling real tenant or confidential deal data.

Microsoft documentation: https://learn.microsoft.com/azure/static-web-apps/build-configuration

## Functionality

- **Overview:** portfolio totals, EGI, operating costs, reserves, underwritten NOI, financing sources, capital needs, warning flags and printable summary.
- **Rent roll:** add/delete any number of buildings or row groups (subject to browser/device resources). Groups share the same bedroom count and default rent. Use one row with quantity 1 for an individual apartment. An amount in the rent override applies to that row; a blank uses the bedroom default. A zero rent override is valid. Default rents are shared across buildings, while overrides are row-specific. CPC room count = bedrooms + 2. Building-level switches affect the operating budget.
- **Replacement cost schedule:** assign components to buildings or project-wide; enter quantity, estimated replacement cost, useful life and age; choose which items to include. Items due within the selected rehab window are funded at closing. Included later replacements are forecast in nominal dollars, with recurrence at useful life and escalation, up to 60 years. Hard costs in sources/uses are current-dollar rehab scope. Annualized reserve need is informational only.
- **Operating expenses:** CPC 2026 NYC categories and benchmark rates, weighted by rent roll quantities and building assumptions. Type a rate or adjust the slider; Reset restores its calculated benchmark. Enter actual taxes and other expenses, or add custom annual expenses. Reserve is displayed separately from M&O and can be deducted for debt sizing. The example uses the small-building rate for exactly 20 units because the published schedule doesn't explicitly specify that boundary. Benchmarking is assumed per building. Resident-paid space heating uses the model's 10% of electric space-heating benchmark for common areas only; replace with actual estimates. Use building energy audits, contracts, approved tax exemption and historic expenses where appropriate.
- **Development budget:** linked rehab hard costs, hard/soft contingency, debt payoff, initial operating and replacement reserves, itemized soft costs, developer fee, financing/closing fees, acquisition and other uses. Edit source items (equity, existing reserve transfers, deferred fee, grants, tax credit equity and additional funding). All itemized uses and sources immediately feed the financing engine. Unallocated amounts remain in addition to line items for compatibility with previously saved models.
- **Financing:** review linked total uses and other modeled sources, set retained debt service, and size new permanent debt. Set bank rate, amortization, maturity, cap and optional manual amount. Set City stated interest, annual cash-paid rate, initial maturity, illustrative extension and cap. Defaults are 1.15 combined DSCR, 6.25% bank rate, 30-year amortization/term, 2.5% stated and 1% paid City interest, 30-year initial maturity, and hypothetical 10-year extension. These are editable illustrative terms, not a program-specific loan commitment.
- **Mortgage schedule:** annualized monthly bank amortization with opening balance, principal, interest, regular payments, maturity balloon and closing balance; annual City paid/deferred interest and balloon; retained annual payments and optional maturity balloon. Model the original City maturity by default; turn on the extension scenario explicitly.
- **Cash flow:** adjustable 1–60 year projection (default 40), residential and other income growth 2%, M&O and reserve growth 3%, ongoing DSCR floor 1.05. Annual NOI, regular DSCR, cash flow after reserve deposit and regular debt service, forecast replacements, reserve roll-forward, uncovered capex, balloons, net annual and cumulative cash flow. Displays the first negative operating or net year, first below-floor year, year-15 and minimum DSCR, and an annual chart.
- **Export / import:** full model JSON; section CSVs including detailed development budget, mortgage schedule and cash flow; printable views. Browser autosaves locally. Export JSON to retain or move a scenario. Import replaces the current local scenario after confirmation. Existing version-1 models are accepted; old lump-sum costs and sources remain as unallocated amounts, while new itemized rows start at zero. The browser storage key is unchanged so same-origin upgrades can load saved models. Do not use sensitive real tenant names or data in this prototype.

## Calculation logic

**Income and expenses**
- Gross potential rent = sum of (unit count × applied monthly rent × 12).
- EGI = residential gross rent × (1 – vacancy/collections rate) + net collected other income.
- NOI before reserve = EGI – M&O, excluding reserve.
- Underwritten NOI = NOI before reserve – annual reserve if the reserve toggle is enabled.
- All inputs are nominal US dollars. Figures display rounded, and sizing uses unrounded amounts.

**Hard costs**
- Remaining life = max(0, useful life – age).
- Replacement cost = quantity × unit cost.
- Rehab hard costs = sum of included components due within the rehab window.
- Forecast: currently funded components reset at closing; later items start at remaining life, then repeat every useful-life interval. Future replacement costs escalate annually.
- Annualized reserve need = sum of included component replacement costs / life, ignoring inflation. This is not the same as a cash reserve deposit.

**Debt and gap**
- Total uses = rehab hard costs + hard contingency + itemized and unallocated soft costs + soft contingency on all soft costs + payoff + initial operating/other reserves + separately funded replacement reserve + itemized and unallocated other uses.
- Need = max(0, uses – equity – existing reserve sources – itemized and unallocated other closing sources).
- Maximum available annual service for new debt = max(0, underwritten NOI / target DSCR – retained debt service). If retained debt itself breaches coverage, the model flags it.
- Bank annual constant = 12 × monthly amortizing payment per $1 principal. Zero interest = 1 / amortization years. Bank maturity balance uses remaining scheduled payments.
- City annual cash pay = original City principal × paid rate. Deferred rate = max(0, overall interest rate – paid rate). Estimated City balloon = principal × (1 + deferred rate/12)^(12 × years). Enter actual note assumptions. No deferred balances are included in annual current-pay debt service. An extension is hypothetical and must be approved; this simplified calculation assumes unchanged terms.
- Auto sizing maximizes funded need with nonnegative bank B and City C, B+C ≤ need, B×bank constant + C×paid rate ≤ available debt service, and any entered caps. Among equal total funding mixes, maximizes bank principal (consistent with bank-first leverage). Thus it accounts for City paid interest rather than sizing bank to full capacity first and overlooking City cash pay.
- City Capital required = max(0, need – modeled bank). City Capital modeled = coverage/cap-constrained City source (or manual amount). Any unfundable difference is displayed clearly. Manual amounts can breach coverage or caps, with warnings. Zero cap means no entered cap, not a prohibition.
- Actual combined DSCR = NOI / (bank annual debt service + paid City annual interest + retained annual debt service). When debt service is zero, DSCR is not applicable (—).
- Remaining gap = total uses – total modeled sources; negative means overfunded.

**Multi-year cash flow and mortgage schedule**
- Closing is year 0; year 1 represents the first full stabilized 12 months. Calendar labels = closing year + projection year. All growth starts in year 2. Residential gross income and other income have separate growth rates. Vacancy is kept constant. Base M&O trends at the single entered annual expense rate; reserve deposits trend separately.
- Bank payments are fixed, calculated from monthly amortization; annual opening/closing balances come from the remaining monthly payments. At maturity any residual principal is a balloon (not included twice in scheduled principal). City interest paid in cash remains a percentage of original principal; deferred interest accrues monthly on the outstanding City balance. City balloon occurs at initial maturity unless the illustrative extension switch is enabled. All debt balances are shown after their contractual maturity payment; this is an assumption, not proof of payment. No refinance or new proceeds are automatically assumed.
- Retained debt is modeled only as annual service and optionally a term and maturity balloon. Term zero has regular payments continuing throughout the horizon, no balloon. It is not a retained-loan principal amortization schedule.
- DSCR = underwritten NOI / regular bank, City and retained debt service. The reserve toggle controls whether deposits reduce NOI for coverage. If there is no regular service, DSCR is undefined. Balloon payments are separate one-time obligations, not regular debt service.
- Operating cash flow = NOI before reserve – replacement reserve deposit – regular debt service. Reserve deposit is deducted from actual cash even when excluded from underwritten NOI for coverage; this fixes the original model's cash-flow label.
- Forecast future replacements come from the capital schedule, with the projection horizon applied. Start with the dedicated initial replacement reserve; add annual deposit; draw up to available balance for replacement costs. Additional uncovered replacement costs reduce current-year cash flow. With the capex switch off, scheduled costs are shown but not included in cash flow or reserve draws.
- Net annual cash flow = operating cash flow – uncovered replacement cost – all due balloons. Cumulative net is the simple sum across projected years, not a verified unrestricted operating account balance. Initial operating reserves, sweeps, income taxes, owner distributions, future debt refinancing, developer fee repayment and interest on reserves are not explicitly modeled.
- Defaults of 2% income growth, 3% operating expense growth, 3% reserve trends and the 1.05 ongoing coverage monitoring floor are illustrative terms, not universally binding program requirements. For the HPD LIHTC preservation term sheet, see the linked source and its Year-15 cash-flow-sweep condition.

## References

- NYC HPD official CPC 2026 standards: https://www.nyc.gov/assets/hpd/downloads/pdfs/services/cpc-maintenance-operations-standards.pdf
- HPD preservation M&O guidance: https://www.nyc.gov/site/hpd/services-and-information/underwriting-electric-high-performance-buildings.page
- HPD loan program finder: https://www.nyc.gov/site/hpd/services-and-information/loan-program-finder.page
- HPD Year 15 preservation term sheet: https://www.nyc.gov/assets/hpd/downloads/pdfs/services/lihtc-preservation-year-15-program-term-sheet.pdf

This is a preliminary year-one underwriting, development budget and multi-year capital and cash flow planning tool. It is not a substitute for a regulated underwriting workbook, appraisal, physical needs assessment, sources-and-uses approval, or official HPD/CPC term sheets. The model does not perform construction-period draw or interest modeling (enter estimates manually), lease-level rent restrictions, dynamic tax exemption phase-outs, regulatory rent/AMI eligibility, LTV or I/E enforcement, LIHTC calculations, or building-level allocations of loan proceeds. Enter financing constraints manually. In particular, verify actual HPD program limits, required rates, fees, reserves, underwriting conventions, and extension authority before making decisions.

## Tests

With Node.js 20 or later, run from the unzipped project:
```bash
node --test tests/*.test.cjs
```
The tests cover rent roll aggregation, room calculations, expense overrides/weights, capital scope and forecast, bank debt, combined debt service, financing caps and edge cases, itemized budget reconciliation, legacy JSON migration, mortgage amortization and balloon dates, City extension, reserve draws, projected cash flow and negative years, and view-render runtime smoke checks across all eight tabs. Full browser visual/interaction testing was not completed in the build environment. Deployment has not been performed against your Azure subscription.
