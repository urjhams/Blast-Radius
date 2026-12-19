# Blast Radius

See every ticket, page and person relying on a decision before you change it.

Blast Radius is an Atlassian Forge app for Confluence and Jira. Open a Confluence page that holds a technical decision and press **Blast Radius** under its title. The app finds the tickets and pages that rely on it, including the ones nobody linked, and shows the quote that proves each one.

![The map of a sample decision](docs/app-map.png)

## Try it

1. Install the app in Confluence, then connect Jira on the same site.
2. In Confluence, open **Apps**, then **Blast Radius**.
3. Pick a Jira project and a Confluence space, then press **Create sample decision**. This makes one decision page and 40 tickets and pages with invented names.
4. Open the decision page and press **Blast Radius** under its title.

The sample opens with a saved AI answer, and the screen says so. **Check again with AI** runs it live. **Remove sample** on the app's page deletes what the app created.

For your own page, put the decision below a heading called **Decision**.

## What it does with your data

- It reads Jira and Confluence as you, so it only finds what you may see.
- It writes nothing to Jira or Confluence until you press a button.
- It shows no AI claim without a quote copied word for word from the ticket or page. When no quote matches for a linked item, it says so and asks you to check it.
- The text of tickets and pages goes to a Claude model through Forge. The app stores that text only while a check is running, for one day at most. Results, with their quotes, stay in Forge storage.

## Limits

- One check covers up to 60 items, and a site gets 20 checks a day.
- Tickets nobody linked are found in two ways: by the decision's keywords in all of Jira, and by AI in the 100 latest other tickets of the projects that are already linked, or of all projects when no ticket is linked. Older tickets without a keyword can be missed. The app says how many it looked through.
- The app finds pages that the decision links to, not pages that link to the decision.
- On a site where the app has not yet seen a Confluence link on a ticket, a ticket linked only from Jira can be missed. When the app finds such a ticket by its text, it does recognise the link.

## Development

```
npm install
npm run dev          # the screen with sample data, no Atlassian site needed
npm run check        # types, unit tests and build
npm run test:screen  # the screen in Chrome
npm run forge -- deploy -e development
npm run forge -- install -e development   # choose Confluence, then connect Jira
```

[The design](DESIGN.md), [the specs](docs/SPECS.md) and [the plan](docs/PLAN.md) are in this repository.
