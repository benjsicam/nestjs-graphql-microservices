# Root tasks for the web app, the API gateway and the microservices.
# Run `make help` to list them.

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help

# The steps of `start` must run in order, even under `make -j`.
.NOTPARALLEL:

# The packages that talk gRPC, and so need the shared .proto files
SERVICE_PACKAGES := \
	api-gateway \
	microservices/comments-svc \
	microservices/mailer-svc \
	microservices/posts-svc \
	microservices/users-svc

PACKAGES := $(SERVICE_PACKAGES) web-app

PROTOC_GEN_DOC_IMAGE ?= pseudomuto/protoc-gen-doc

# Runs an npm command in every package of a list, stopping at the first failure.
define in_each
	@for pkg in $(1); do \
		echo "==> $$pkg: npm $(2)"; \
		(cd "$$pkg" && npm $(2)); \
	done
endef

# Runs an npm command in every package.
in_each_package = $(call in_each,$(PACKAGES),$(1))

.PHONY: help
help: ## List the available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

.PHONY: install
install: ## Install npm dependencies in every package
	$(call in_each_package,install)

.PHONY: lint
lint: ## Lint every package and fix what ESLint can fix
	$(call in_each_package,run lint:fix)

.PHONY: copy-protos
copy-protos: ## Copy the shared .proto files from _proto into every gRPC package
	$(call in_each,$(SERVICE_PACKAGES),run copy:protos)

.PHONY: build
build: copy-protos ## Copy the protos and compile every package
	$(call in_each_package,run build)

.PHONY: schema
schema: ## Write the gateway's schema to api-gateway/schema.graphql and regenerate the web app's GraphQL types
	cd api-gateway && npm run schema:update
	cd web-app && npm run codegen

.PHONY: web-dev
web-dev: ## Run the web app's dev server on http://localhost:5173, with /graphql forwarded to the gateway on :3000
	cd web-app && npm run dev

.PHONY: docker-build
docker-build: ## Build the Docker images
	docker compose build

.PHONY: docker-start
docker-start: ## Start all containers with Docker Compose (the web app on http://localhost:8080)
	docker compose up

.PHONY: docker-teardown
docker-teardown: ## Stop and remove the containers
	docker compose down

.PHONY: start
start: install lint build docker-build docker-start ## Install, lint, build, then run everything in Docker

.PHONY: proto-docs
proto-docs: ## Generate docs/proto/docs.md from the .proto files
	docker run --rm \
		-v "$(CURDIR)/docs/proto:/out" \
		-v "$(CURDIR)/_proto:/protos" \
		$(PROTOC_GEN_DOC_IMAGE) --doc_opt=markdown,docs.md

.PHONY: jwt-secret
jwt-secret: ## Print a random secret for the JWT_*_SECRET variables
	@openssl rand -base64 32
