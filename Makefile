# Manual dependency maintenance for this repo.
#
# CI never calls this file: the workflows in .github/workflows run pnpm
# directly, and `pnpm install --frozen-lockfile` there is what proves the
# lockfile matches package.json. This is the console for doing an update run
# by hand, so the commands (and the order to run them in) live somewhere
# other than someone's shell history.
#
# Everything goes through pnpm. package.json and pnpm-lock.yaml are written
# by pnpm in the same step, never by hand, so the manifest can't drift from
# the lockfile. Requires GNU make and a POSIX shell (Git Bash on Windows).

.DEFAULT_GOAL := help

PNPM ?= pnpm

.PHONY: help install outdated update update-now update-pnpm check-node \
        audit peers dedupe verify verify-clean clean

help: ## Show this help
	@echo "Dependency maintenance targets:"
	@echo
	@grep -E '^[a-z-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "Usual run:  make update && make verify-clean"

install: ## Install exactly what the lockfile says, as CI does
	$(PNPM) install --frozen-lockfile

outdated: ## Show what is behind latest
	@$(PNPM) outdated || true
	@echo
	@echo "Note: pnpm hides releases younger than minimumReleaseAge (24h by"
	@echo "default), so a just-published version shows up here a day late."
	@echo "The 'typescript 6.0.3 -> 7.0.2' row is the deliberate typescript-6"
	@echo "alias that ESLint lints through; leave it on 6.x."

update: ## Move every dependency to latest and rewrite the lockfile
	$(PNPM) up --latest
	@$(PNPM) audit || true
	@git --no-pager diff --stat package.json pnpm-lock.yaml

update-now: ## Same, but also take releases younger than pnpm's 24h cooldown
	$(PNPM) --config.minimumReleaseAge=0 up --latest
	@$(PNPM) audit || true
	@git --no-pager diff --stat package.json pnpm-lock.yaml

update-pnpm: ## Update pnpm itself and sync engines.pnpm to it
	$(PNPM) self-update
	@node -e 'const fs=require("fs"),f="package.json",p=JSON.parse(fs.readFileSync(f,"utf8")),v=p.packageManager.split("@")[1];p.engines.pnpm=">="+v;fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n");console.log("engines.pnpm -> >="+v)'

check-node: ## Compare .nvmrc against the latest Node release on each line
	@node -e 'const https=require("node:https"),fs=require("fs");const pin=fs.readFileSync(".nvmrc","utf8").trim();https.get("https://nodejs.org/dist/index.json",r=>{let b="";r.on("data",c=>b+=c);r.on("end",()=>{const all=JSON.parse(b);const line=pin.split(".")[0];const newest=all.find(x=>x.version.startsWith("v"+line+"."));console.log(".nvmrc pins "+pin+"; newest v"+line+" is "+(newest?newest.version.slice(1)+(newest.lts?" (LTS "+newest.lts+")":""):"unknown"));const lts=all.find(x=>x.lts);console.log("newest LTS overall: "+lts.version.slice(1)+" (LTS "+lts.lts+")")})})'

audit: ## Report known vulnerabilities, dev dependencies included
	$(PNPM) audit

peers: ## Report unmet peer dependencies
	$(PNPM) peers check

dedupe: ## Fail if the lockfile carries duplicate versions
	$(PNPM) dedupe --check

verify: ## Run every gate CI runs, against the current node_modules
	$(PNPM) run lint:check
	$(PNPM) run format:check
	$(PNPM) exec tsc --noEmit
	$(PNPM) run test:run
	$(PNPM) run build

verify-clean: ## Same, from a deleted node_modules — what an update run must pass
	rm -rf node_modules
	$(PNPM) install --frozen-lockfile
	@$(MAKE) verify
	$(PNPM) audit

clean: ## Remove dist and node_modules
	$(PNPM) run clean
	rm -rf node_modules
