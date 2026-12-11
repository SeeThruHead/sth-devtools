import { expect, test } from "@playwright/test"
import type { Page } from "@playwright/test"
import { demo, devtools } from "./places.ts"

const addNote = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: "New note" }).fill(text)
  await page.getByRole("button", { name: "Add note" }).click()
  await expect(page.getByRole("list", { name: "Notes" }).getByText(text)).toBeVisible()
}

const openPanel = async (page: Page) => {
  const panel = await page.context().newPage()

  await panel.goto(devtools)
  await expect(panel.getByRole("list", { name: "Entries" }).getByRole("button").first()).toBeVisible()

  return panel
}

test("the panel shows what the app did, with the state at each entry", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "buy milk")

  const panel = await openPanel(page)
  const entries = panel.getByRole("list", { name: "Entries" })

  await entries.getByRole("button", { name: /Submitted/ }).click()
  await expect(panel.getByRole("heading", { name: /Submitted/ })).toBeVisible()
  await expect(panel.getByRole("region", { name: "/NotesPage", exact: true })).toContainText("draft")

  await entries.getByRole("button", { name: /Added/ }).click()
  await panel.getByRole("button", { name: "Changes" }).click()
  await expect(panel.getByRole("list", { name: "Changes" })).toContainText("/status")
})

test("a Command run's trace shows its spans in the page and on the server", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "call the bank")

  const panel = await openPanel(page)

  await panel
    .getByRole("list", { name: "Entries" })
    .getByRole("button", { name: /demo\/AddNote ended/ })
    .last()
    .click()
  await panel.getByRole("button", { name: "Trace" }).click()

  const spans = panel.getByRole("list", { name: "Spans" })

  await expect(spans.getByRole("listitem", { name: /^demo\/AddNote, page/ })).toBeVisible()
  await expect(spans.getByRole("listitem", { name: /^Notebook\.write, server/ })).toBeVisible()
})

test("a saved log loads back as its own session with the same entries", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "water plants")

  const panel = await openPanel(page)
  const downloaded = panel.waitForEvent("download")

  await panel.getByRole("button", { name: "Save log" }).click()

  const file = await (await downloaded).path()
  const chooser = panel.waitForEvent("filechooser")

  await panel.getByRole("button", { name: "Load log" }).click()
  await (await chooser).setFiles(file)

  await expect(panel.getByRole("combobox", { name: "Session" })).toHaveValue(/^notes log #\d+$/)
  await expect(panel.getByRole("list", { name: "Entries" }).getByRole("button", { name: /Submitted/ })).toBeVisible()
})

test("showing the page at an earlier entry paints that state, and live comes back", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "first thing")
  await addNote(page, "second thing")

  const panel = await openPanel(page)

  await panel.getByRole("list", { name: "Entries" }).getByRole("button", { name: /Added/ }).first().click()
  await panel.getByRole("button", { name: "Show the page here" }).click()
  await expect(panel.getByRole("status")).toContainText("Showing the page as it was")
  await expect(page.getByRole("status")).toHaveText('Added "first thing".')

  await panel.getByRole("button", { name: "Back to live" }).click()
  await expect(page.getByRole("status")).toHaveText('Added "second thing".')
})

test("the component map and the entities show how the app is built and what the cluster did", async ({ page }) => {
  await page.goto(demo)
  await addNote(page, "read a book")
  await page.getByRole("button", { name: "Star read a book" }).click()

  const panel = await openPanel(page)

  await panel.getByRole("button", { name: "How it works" }).click()

  const notesPage = panel.getByRole("region", { name: "NotesPage" })

  await expect(notesPage).toContainText("Submitted")
  await expect(notesPage).toContainText("demo/AddNote")
  await expect(panel.getByRole("region", { name: "NoteRow" })).toContainText("demo/StarNote")

  await panel.getByRole("button", { name: "Entities" }).click()
  await expect(panel.getByRole("region", { name: "Notebook inbox" })).toContainText("Notebook/Add")
})
