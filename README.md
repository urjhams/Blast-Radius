# Blast Radius

**Before you change a technical decision, see every ticket, page and person relying on it.**

Teams write decisions in Confluence and build on them in Jira for years. The link between the two is usually missing, so a change breaks work nobody thought of.

Blast Radius is an Atlassian Forge app. Press one button under a Confluence page and you get this:

![The map of a sample decision](docs/app-map.png)

1. **See it.** The decision is split into sentences (A, B, C, D). Around each one stands the work that relies on it, including work **nobody linked**.
2. **Trust it.** AI makes no claim without a quote from the ticket or page, and code checks that quote word for word.
3. **Act on it.** Ask **What if this changes?** for one sentence. In the sample, 9 items are affected instead of 28. Then link what was missing and send each owner a comment. Nothing is written until you press the button.

Built with Forge, Forge LLM (Claude), Teamwork Graph, the Jira and Confluence APIs, and React. There is no server outside Atlassian.

## Try it

1. Install the app in Confluence, then connect Jira on the same site.
2. In Confluence, open **Apps**, then **Blast Radius**, and press **Create sample decision**.
3. Open the new page and press **Blast Radius** under its title.

The sample has invented names and opens with a saved AI answer. **Check again with AI** runs it live, and **Remove sample** deletes it. On your own page, put the decision below a heading called **Decision**.

## More

<details>
<summary>What it does with your data</summary>

- It reads Jira and Confluence as you, so it only finds what you may see.
- It writes nothing to Jira or Confluence until you press a button.
- When no quote matches for a linked item, it says so and asks you to check it.
- The text of tickets and pages goes to a Claude model through Forge. The app stores that text only while a check is running, for one day at most. Results, with their quotes, stay in Forge storage.

</details>

<details>
<summary>Limits</summary>

- One check covers up to 60 items, and a site gets 20 checks a day.
- Tickets nobody linked are found in two ways: by the decision's keywords in all of Jira, and by AI in the 100 latest other tickets of the projects that are already linked, or of all projects when no ticket is linked. Older tickets without a keyword can be missed. The app says how many it looked through.
- The app finds pages that the decision links to, not pages that link to the decision.
- On a site where the app has not yet seen a Confluence link on a ticket, a ticket linked only from Jira can be missed. When the app finds such a ticket by its text, it does recognise the link.

</details>

<details>
<summary>Development</summary>

```
npm install
npm run dev          # the screen with sample data, no Atlassian site needed
npm run check        # types, unit tests and build
npm run test:screen  # the screen in Chrome
npm run forge -- deploy -e development
npm run forge -- install -e development   # choose Confluence, then connect Jira
```

</details>

[Design](DESIGN.md), [specs](docs/SPECS.md), [plan](docs/PLAN.md)
