import * as vscode from "vscode";
import { PlanTabs } from "./commands";
import { addressOf, PLAN_LANGUAGE, PLAN_SCHEME, PlanAddress, tabOf } from "./planshow";

/**
 * The plans' tabs (#149): a content provider of the scheme `watchbill-plan`, whose documents VS Code opens read-only, as
 * it shows a file at a commit. A tab holds the text `wb plan show` printed when it was opened; a refresh reads it again.
 * The texts are a cache: a tab VS Code restores after a reload is read again of `wb`.
 */
export class PlanDocuments implements vscode.TextDocumentContentProvider, PlanTabs, vscode.Disposable {
  /** The text of each tab whose read did not fail, by its URI. */
  private readonly texts = new Map<string, string>();
  private readonly changes = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.changes.event;

  /** `read` runs `wb plan show` for the address, and says a failure itself: then it gives `undefined`. */
  constructor(private readonly read: (address: PlanAddress) => Promise<string | undefined>) {}

  async provideTextDocumentContent(uri: vscode.Uri): Promise<string> {
    const kept = this.texts.get(uri.toString());
    if (kept !== undefined) {
      return kept;
    }
    const address = addressOf(uri.path, uri.query);
    if (!address) {
      return "";
    }
    const text = await this.read(address);
    if (text === undefined) {
      return `wb plan show ${address.plan} failed: what wb said is in the Watchbill Output channel.\n`;
    }
    this.texts.set(uri.toString(), text);
    return text;
  }

  shown(folder: string | undefined, plan: string): string | undefined {
    const tab = this.openTabs().find(({ address }) => address.folder === folder && address.plan === plan);
    return tab ? this.texts.get(tab.uri.toString()) : undefined;
  }

  /** A document VS Code opened: one of a plan's tab is coloured as YAML, also where VS Code restores it after a reload. */
  async opened(doc: vscode.TextDocument): Promise<void> {
    if (doc.uri.scheme === PLAN_SCHEME && doc.languageId !== PLAN_LANGUAGE) {
      await vscode.languages.setTextDocumentLanguage(doc, PLAN_LANGUAGE);
    }
  }

  async open(address: PlanAddress, text: string): Promise<void> {
    const uri = vscode.Uri.from({ scheme: PLAN_SCHEME, ...tabOf(address) });
    this.texts.set(uri.toString(), text);
    // A document VS Code holds already is given the new text.
    this.changes.fire(uri);
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(await vscode.languages.setTextDocumentLanguage(doc, PLAN_LANGUAGE));
  }

  /** ↻ (#149): each plan's tab open reads `wb plan show` again. A tab whose read fails keeps its text. */
  async refresh(): Promise<void> {
    for (const { uri, address } of this.openTabs()) {
      const text = await this.read(address);
      if (text !== undefined) {
        this.texts.set(uri.toString(), text);
        this.changes.fire(uri);
      }
    }
  }

  /** The tabs of plans open in this window, each once. */
  private openTabs(): { uri: vscode.Uri; address: PlanAddress }[] {
    const seen = new Set<string>();
    const found: { uri: vscode.Uri; address: PlanAddress }[] = [];
    for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
      const uri = tab.input instanceof vscode.TabInputText ? tab.input.uri : undefined;
      const address = uri?.scheme === PLAN_SCHEME ? addressOf(uri.path, uri.query) : undefined;
      if (uri && address && !seen.has(uri.toString())) {
        seen.add(uri.toString());
        found.push({ uri, address });
      }
    }
    return found;
  }

  dispose(): void {
    this.changes.dispose();
    this.texts.clear();
  }
}
