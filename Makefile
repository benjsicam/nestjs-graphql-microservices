# Root tasks for the API gateway and microservices.
# Run `make help` to list them.

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c
.DEFAULT_GOAL := help

# The steps of `start` must run in order, even under `make -j`.
.NOTPARALLEL:

PACKAGES := \
	api-gateway \
	microservices/comments-svc \
	microservices/mailer-svc \
	microservices/posts-svc \
	microservices/users-svc

PROTOC_GEN_DOC_IMAGE ?= pseudomuto/protoc-gen-doc

# Runs an npm command in every package, stopping at the first failure.
define in_each_package
	@for pkg in $(PACKAGES); do \
		echo "==> $$pkg: npm $(1)"; \
		(cd "$$pkg" && npm $(1)); \
	done
endef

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
copy-protos: ## Copy the shared .proto files from _proto into every package
	$(call in_each_package,run copy:protos)

.PHONY: build
build: copy-protos ## Copy the protos and compile every package
	$(call in_each_package,run build)

.PHONY: docker-build
docker-build: ## Build the Docker images
	docker compose build

.PHONY: docker-start
docker-start: ## Start all containers with Docker Compose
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
