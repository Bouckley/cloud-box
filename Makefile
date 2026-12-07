# Cloud Box developer commands. Run `make` for the list.
# Every path is quoted: the repo may live in a directory with spaces.

SHELL := /bin/bash
.SHELLFLAGS := -euo pipefail -c
.DEFAULT_GOAL := help

DATA_DIR := $(CURDIR)/.data
DIST_DIR := $(CURDIR)/dist
VERSION  ?= $(shell git describe --always --dirty 2>/dev/null || echo dev)

.PHONY: help dev web test test-e2e test-arm64 build-pi pi-bundle reset-dev lint generate check-generated app-android test-app apk-e2e test-phone

help: ## List targets
	@grep -E '^[a-z0-9-]+:.*## ' Makefile | awk 'BEGIN {FS = ":.*## "} {printf "  %-16s %s\n", $$1, $$2}'

dev: ## Run boxd (simulated hardware, https://localhost:8443) and the web app (Vite, http://localhost:5173)
	DATA_DIR="$(DATA_DIR)" "$(CURDIR)/scripts/dev.sh"

web: ## Build the web app into box/web/dist (embedded by boxd)
	pnpm --filter @cloudbox/web --fail-if-no-match build

test: ## Go tests (with -race, with and without the sim tag), TypeScript tests and the contract test
	go -C box test -race -count=1 ./...
	go -C box test -race -count=1 -tags sim ./...
	pnpm test
	pnpm --filter @cloudbox/api-client test:contract

test-e2e: ## Playwright + axe web tests (Chromium; builds the web app and a sim boxd first)
	pnpm --filter @cloudbox/e2e test:e2e

app-android: ## Build and install the phone app (debug) on the running Android emulator
	cd app && npx expo run:android --variant debug

test-app: ## Phone app unit tests (Jest; also part of make test)
	pnpm --filter app test

apk-e2e: ## Build the E2E release APK (x86_64, EXPO_PUBLIC_E2E=1) that test-phone installs
	cd app && EXPO_PUBLIC_E2E=1 npx expo prebuild -p android --no-install
	cd app/android && EXPO_PUBLIC_E2E=1 NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=x86_64

FLOWS ?= e2e-phone/flows/smoke.yaml
APK ?= app/android/app/build/outputs/apk/release/app-release.apk

test-phone: ## Maestro phone journeys on the running Android emulator (FLOWS="e2e-phone/flows/x.yaml ...", APK=...)
	pnpm --filter e2e-phone start --platform android --apk "$(APK)" --flows $(foreach f,$(FLOWS),"$(f)")

test-arm64: ## Go tests on linux/arm64 under QEMU (Docker)
	"$(CURDIR)/deploy/docker/test-arm64.sh"

build-pi: web ## Cross-compile boxd, with the web app embedded, for the Raspberry Pi (linux/arm64)
	mkdir -p "$(DIST_DIR)"
	GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go -C box build -trimpath \
		-ldflags "-s -w -X main.version=$(VERSION)" \
		-o "$(DIST_DIR)/boxd-linux-arm64" ./cmd/boxd
	@echo "built $(DIST_DIR)/boxd-linux-arm64"

pi-bundle: build-pi ## Package boxd and the Pi install files into dist/cloudbox-pi.tar.gz (docs/09)
	rm -rf "$(DIST_DIR)/cloudbox-pi"
	mkdir -p "$(DIST_DIR)/cloudbox-pi"
	cp "$(DIST_DIR)/boxd-linux-arm64" "$(DIST_DIR)/cloudbox-pi/boxd"
	cp deploy/pi/install.sh deploy/pi/logind-power-button.conf deploy/pi/watchdog.conf \
		deploy/pi/cloudbox.default deploy/pi/99-cloudbox-leds.rules deploy/systemd/cloudbox.service "$(DIST_DIR)/cloudbox-pi/"
	tar -C "$(DIST_DIR)" -czf "$(DIST_DIR)/cloudbox-pi.tar.gz" cloudbox-pi
	@echo "built $(DIST_DIR)/cloudbox-pi.tar.gz"

reset-dev: ## Delete local dev data (./.data), including the dev TLS certificate
	@echo "deleting $(DATA_DIR) (dev data and dev certificate; paired dev apps must re-pair)"
	rm -rf -- "$(DATA_DIR)"

lint: ## gofmt, go vet, ESLint and Prettier
	@unformatted="$$(gofmt -l box)"; if [ -n "$$unformatted" ]; then echo "gofmt needed:"; echo "$$unformatted"; exit 1; fi
	go -C box vet ./...
	go -C box vet -tags sim ./...
	pnpm lint

generate: ## Regenerate packages/api-client from api/openapi.yaml
	pnpm --filter @cloudbox/api-client generate

check-generated: generate ## Fail if the generated API client is out of date
	@git diff --exit-code -- packages/api-client/src || { echo "packages/api-client is out of date: run 'make generate' and commit"; exit 1; }
