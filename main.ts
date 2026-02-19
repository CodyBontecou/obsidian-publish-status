import {
	App,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TFile,
	WorkspaceLeaf,
} from "obsidian";

// ── Settings ────────────────────────────────────────────────────────────────

interface PublishStatusSettings {
	publishedField: string;
	publishDateField: string;
}

const DEFAULT_SETTINGS: PublishStatusSettings = {
	publishedField: "published",
	publishDateField: "publish_date",
};

// ── Plugin ──────────────────────────────────────────────────────────────────

export default class PublishStatusPlugin extends Plugin {
	settings: PublishStatusSettings = DEFAULT_SETTINGS;
	private statusBarEl: HTMLElement | null = null;

	async onload() {
		await this.loadSettings();

		// Status bar item
		this.statusBarEl = this.addStatusBarItem();
		this.statusBarEl.addClass("publish-status-bar");
		this.statusBarEl.onClickEvent(() => this.togglePublishStatus());

		// Refresh on file open / change
		this.registerEvent(
			this.app.workspace.on("file-open", () => this.refreshStatusBar())
		);
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () =>
				this.refreshStatusBar()
			)
		);
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				const active = this.app.workspace.getActiveFile();
				if (active && file.path === active.path) {
					this.refreshStatusBar();
				}
			})
		);

		// Command: List unpublished notes
		this.addCommand({
			id: "list-unpublished-notes",
			name: "List unpublished notes",
			callback: () => this.openUnpublishedModal(),
		});

		// Settings tab
		this.addSettingTab(new PublishStatusSettingTab(this.app, this));

		// Initial paint
		this.refreshStatusBar();
	}

	onunload() {
		this.statusBarEl = null;
	}

	// ── Settings helpers ────────────────────────────────────────────────────

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData()
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	// ── Status bar ──────────────────────────────────────────────────────────

	private async refreshStatusBar() {
		if (!this.statusBarEl) return;

		const file = this.app.workspace.getActiveFile();
		if (!file || file.extension !== "md") {
			this.statusBarEl.setText("");
			this.statusBarEl.removeAttribute("title");
			return;
		}

		const state = await this.getPublishState(file);

		switch (state) {
			case "published":
				this.statusBarEl.setText("✅ Published");
				this.statusBarEl.setAttribute(
					"title",
					"Published & up-to-date"
				);
				break;
			case "stale":
				this.statusBarEl.setText("⚠️ Stale");
				this.statusBarEl.setAttribute(
					"title",
					"Published but modified since publish date"
				);
				break;
			case "draft":
				this.statusBarEl.setText("❌ Draft");
				this.statusBarEl.setAttribute("title", "Not published");
				break;
		}
	}

	// ── Core logic ──────────────────────────────────────────────────────────

	async getPublishState(
		file: TFile
	): Promise<"published" | "stale" | "draft"> {
		const cache = this.app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter;

		if (!fm || !fm[this.settings.publishedField]) {
			return "draft";
		}

		const publishDateRaw = fm[this.settings.publishDateField];
		if (!publishDateRaw) {
			// Marked published but no date → treat as stale
			return "stale";
		}

		const publishDate = new Date(publishDateRaw).getTime();
		if (isNaN(publishDate)) {
			return "stale";
		}

		const fileStat = await this.app.vault.adapter.stat(file.path);
		const mtime = fileStat?.mtime ?? 0;

		// Give a 1-second grace period to account for the write that sets the frontmatter
		if (mtime > publishDate + 1000) {
			return "stale";
		}

		return "published";
	}

	// ── Toggle publish ──────────────────────────────────────────────────────

	private async togglePublishStatus() {
		const file = this.app.workspace.getActiveFile();
		if (!file || file.extension !== "md") {
			new Notice("No active markdown file.");
			return;
		}

		const state = await this.getPublishState(file);

		await this.app.fileManager.processFrontMatter(file, (fm) => {
			if (state === "draft" || state === "stale") {
				// Publish / re-publish
				fm[this.settings.publishedField] = true;
				fm[this.settings.publishDateField] = new Date().toISOString();
				new Notice("Marked as published ✅");
			} else {
				// Unpublish
				fm[this.settings.publishedField] = false;
				delete fm[this.settings.publishDateField];
				new Notice("Marked as draft ❌");
			}
		});

		// Small delay so the metadata cache catches up
		setTimeout(() => this.refreshStatusBar(), 200);
	}

	// ── Unpublished modal ───────────────────────────────────────────────────

	private async openUnpublishedModal() {
		const files = this.app.vault.getMarkdownFiles();
		const results: { file: TFile; state: "draft" | "stale" }[] = [];

		for (const file of files) {
			const state = await this.getPublishState(file);
			if (state === "draft" || state === "stale") {
				results.push({ file, state });
			}
		}

		new UnpublishedModal(this.app, results).open();
	}
}

// ── Unpublished Notes Modal ─────────────────────────────────────────────────

class UnpublishedModal extends Modal {
	private results: { file: TFile; state: "draft" | "stale" }[];

	constructor(
		app: App,
		results: { file: TFile; state: "draft" | "stale" }[]
	) {
		super(app);
		this.results = results;
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("publish-status-modal");

		contentEl.createEl("h2", { text: "Unpublished & Stale Notes" });

		if (this.results.length === 0) {
			contentEl.createEl("p", {
				text: "🎉 All notes are published and up-to-date!",
			});
			return;
		}

		const list = contentEl.createEl("ul", {
			cls: "publish-status-list",
		});

		// Sort: drafts first, then stale, alphabetical within each group
		const sorted = [...this.results].sort((a, b) => {
			if (a.state !== b.state) return a.state === "draft" ? -1 : 1;
			return a.file.basename.localeCompare(b.file.basename);
		});

		for (const { file, state } of sorted) {
			const li = list.createEl("li", {
				cls: "publish-status-list-item",
			});
			const icon = state === "draft" ? "❌" : "⚠️";
			const label = state === "draft" ? "Draft" : "Stale";

			const link = li.createEl("a", {
				text: `${icon} ${file.basename}`,
				cls: "publish-status-link",
				href: "#",
			});
			link.addEventListener("click", (e) => {
				e.preventDefault();
				this.app.workspace.openLinkText(file.path, "", false);
				this.close();
			});

			li.createEl("span", {
				text: ` — ${label}`,
				cls: "publish-status-label",
			});
		}

		contentEl.createEl("p", {
			text: `${this.results.length} note${this.results.length === 1 ? "" : "s"} found`,
			cls: "publish-status-count",
		});
	}

	onClose() {
		this.contentEl.empty();
	}
}

// ── Settings Tab ────────────────────────────────────────────────────────────

class PublishStatusSettingTab extends PluginSettingTab {
	plugin: PublishStatusPlugin;

	constructor(app: App, plugin: PublishStatusPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl("h2", { text: "Publish Status Indicator" });

		new Setting(containerEl)
			.setName("Published field")
			.setDesc(
				'The frontmatter field name used to mark a note as published (boolean). Default: "published"'
			)
			.addText((text) =>
				text
					.setPlaceholder("published")
					.setValue(this.plugin.settings.publishedField)
					.onChange(async (value) => {
						this.plugin.settings.publishedField =
							value.trim() || "published";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Publish date field")
			.setDesc(
				'The frontmatter field name for the publish date (ISO timestamp). Default: "publish_date"'
			)
			.addText((text) =>
				text
					.setPlaceholder("publish_date")
					.setValue(this.plugin.settings.publishDateField)
					.onChange(async (value) => {
						this.plugin.settings.publishDateField =
							value.trim() || "publish_date";
						await this.plugin.saveSettings();
					})
			);
	}
}
