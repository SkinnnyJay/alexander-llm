# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Pin GitHub Actions to commit SHAs, restrict workflow token permissions and group Dependabot updates
- Add package metadata, `CODEOWNERS`, issue forms, `.editorconfig`, `.gitattributes` and a gitleaks configuration

## [0.1.0]

### Added

- Ingest web pages, PDFs, YouTube transcripts and local files into a git-versioned markdown vault
- Compile sources into wiki pages, with an OpenAI or Anthropic key or as a plain copy without one
- Search, answer, verify, debate, watchlists and vault repair from the CLI, most of them also over MCP
- Web dashboard with search, activity, vault browser, with an optional password-protected public mode
- LabWiki research loop that runs experiments in Docker and records the results in the vault
- Optional Redis-backed compile worker
- `doctor` and `onboard` commands, and vault backup to a git bundle
