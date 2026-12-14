# Manual demo and verification

Run `npm test`, then `npm start`. Open http://localhost:3000. Use invented observations and a test account, not sensitive data. Check each item yourself before submission.

- [ ] Register an account (e.g. `fieldtester` with your own test password). Check that the empty journal appears and account details are correct.
- [ ] Add a Great blue heron, Bird, Santa Ana River, count 2, Confirmed, notes “Wading in shallow water.” Use today's date.
- [ ] Add a Western fence lizard, Reptile, Riverside trail, count 1, Uncertain, notes “Basking on a rock.” Choose yesterday's date.
- [ ] Add a California poppy, Plant, Botanic garden, count 8, Confirmed, notes “Several blooms near trail.” Use today's date.
- [ ] Verify 3 observations, 3 species, 3 locations, 11 individuals and 1 record in each of Bird, Reptile and Plant.
- [ ] View the lizard record; edit count to 4. Verify the totals increase to 14 individuals.
- [ ] Search for `lizard`, then clear. Filter for Bird, then clear. Filter Uncertain, then clear. Sort by highest count, oldest date and species A–Z.
- [ ] Save the heron as a favorite. Select Favorites only; verify the other two disappear. Remove favorite and clear filters.
- [ ] Export CSV with a category filter and without filters. Open the CSV and verify the expected records.
- [ ] Delete the poppy: cancel once, then confirm. Verify the record disappears and totals update.
- [ ] Reload the page, sign out and sign back in. Verify the records are persisted.
- [ ] Create a second account in a private browser window; verify the new account cannot see the first account's observations.
- [ ] Test a blank name, invalid count and future date. Confirm that invalid inputs are rejected.
- [ ] Use browser developer tools to check phone, tablet and desktop widths; confirm no horizontal overflow and that buttons/forms are usable.
- [ ] Tab through the interface and modal forms. Verify clear focus and Esc to close dialogs.
- [ ] Check browser console for unexpected errors. An unauthenticated `/api/session` request returns 401 by design on the initial login screen.

## Suggested submission items (verify against Canvas)

- Source code folder or Git repository URL.
- README with setup and 15-feature mapping.
- Test output, screenshots or demo recording if requested by instructor.
- AI assistance acknowledgment consistent with course policy.
- Public HTTPS URL only if successfully deployed and verified.
