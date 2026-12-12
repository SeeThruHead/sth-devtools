import { expect, test } from "@playwright/test"
import type { Page } from "@playwright/test"
import { demo, devtools } from "../e2e/places.ts"

const folder = "../../docs/screenshots"

const addNote = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: "New note" }).fill(text)
  await page.getByRole("button", { name: "Add note" }).click()
  await expect(page.getByRole("list", { name: "Notes" }).getByText(text)).toBeVisible()
}

test("each main view of the panel", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "buy milk")
  await addNote(page, "call the bank")
  await page.getByRole("button", { name: "Star buy milk" }).click()
  await page.screenshot({ path: `${folder}/demo.png` })

  const panel = await page.context().newPage()

  await panel.goto(devtools)

  const entries = panel.getByRole("list", { name: "Entries" })

  await entries.getByRole("button", { name: /Added/ }).last().click()
  await expect(panel.getByRole("region", { name: "/NotesPage", exact: true })).toBeVisible()
  await panel.screenshot({ path: `${folder}/timeline-state.png` })

  await panel.getByRole("button", { name: "Changes" }).click()
  await expect(panel.getByRole("list", { name: "Changes" })).toBeVisible()
  await panel.screenshot({ path: `${folder}/changes.png` })

  await entries
    .getByRole("button", { name: /demo\/AddNote ended/ })
    .last()
    .click()
  await panel.getByRole("button", { name: "Trace" }).click()
  await expect(panel.getByRole("list", { name: "Spans" })).toBeVisible()
  await panel.screenshot({ path: `${folder}/trace.png` })

  await panel.getByRole("button", { name: "How it works" }).click()
  await expect(panel.getByRole("region", { name: "NotesPage" })).toBeVisible()
  await panel.screenshot({ path: `${folder}/component-map.png` })

  await panel.getByRole("button", { name: "Entities" }).click()
  await expect(panel.getByRole("region", { name: "Notebook inbox" })).toBeVisible()
  await panel.screenshot({ path: `${folder}/entities.png` })
})
