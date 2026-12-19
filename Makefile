# Manual dependency maintenance for this repo.
#
# CI never calls this file: the workflows in .github/workflows run bun
# directly, and `bun install --frozen-lockfile` there is what proves the
# lockfile matches package.json. This is the console for doing an update run
# by hand, so the commands (and the order to run them in) live somewhere
# other than someone's shell history.
#
# Everything goes through bun. package.json and bun.lock are written by bun
# in the same step, never by hand, so the manifest can't drift from the
# lockfile. Note that bun is only the package manager and script runner:
# vite, vitest and tsc still run on the Node in .nvmrc via their shebangs.
# Requires GNU make and a POSIX shell (Git Bash on Windows).

.DEFAULT_GOAL := help

BUN ?= bun

.PHONY: help install outdated update update-bun check-node \
        audit verify verify-clean clean

help: ## Show this help
	@echo "Dependency maintenance targets:"
	@echo
	@grep -E '^[a-z-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'
	@echo
	@echo "Usual run:  make update && make verify-clean"

install: ## Install exactly what the lockfile says, as CI does
	$(BUN) install --frozen-lockfile

outdated: ## Show what is behind latest
	@$(BUN) outdated || true
	@echo
	@echo "Note: bun has no minimumReleaseAge, so this lists a version the hour"
	@echo "it is published and 'make update' will take it. The 24h cooling-off"
	@echo "period now lives in .github/dependabot.yml and applies to its PRs only."

update: ## Move every dependency to latest and rewrite the lockfile
	$(BUN) update --latest
	@$(BUN) audit || true
	@git --no-pager diff --stat package.json bun.lock

update-bun: ## Update bun itself and sync packageManager and engines.bun to it
	$(BUN) upgrade
	@BUN_VERSION=$$($(BUN) --version) node -e 'const fs=require("fs"),f="package.json",p=JSON.parse(fs.readFileSync(f,"utf8")),v=process.env.BUN_VERSION;p.packageManager="bun@"+v;p.engines.bun=">="+v;fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n");console.log("packageManager -> bun@"+v+", engines.bun -> >="+v)'

check-node: ## Compare .nvmrc against the latest Node release on each line
	@node -e 'const https=require("node:https"),fs=require("fs");const pin=fs.readFileSync(".nvmrc","utf8").trim();https.get("https://nodejs.org/dist/index.json",r=>{let b="";r.on("data",c=>b+=c);r.on("end",()=>{const all=JSON.parse(b);const line=pin.split(".")[0];const newest=all.find(x=>x.version.startsWith("v"+line+"."));console.log(".nvmrc pins "+pin+"; newest v"+line+" is "+(newest?newest.version.slice(1)+(newest.lts?" (LTS "+newest.lts+")":""):"unknown"));const lts=all.find(x=>x.lts);console.log("newest LTS overall: "+lts.version.slice(1)+" (LTS "+lts.lts+")")})})'

audit: ## Report known vulnerabilities, dev dependencies included
	$(BUN) audit

verify: ## Run every gate CI runs, against the current node_modules
	$(BUN) run lint:check
	$(BUN) run format:check
	$(BUN) x tsc --noEmit
	$(BUN) run test:run
	$(BUN) run build

verify-clean: ## Same, from a deleted node_modules — what an update run must pass
	rm -rf node_modules
	$(BUN) install --frozen-lockfile
	@$(MAKE) verify
	$(BUN) audit

clean: ## Remove dist and node_modules
	$(BUN) run clean
	rm -rf node_modules
