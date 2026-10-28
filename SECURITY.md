# Security policy

## Reporting a vulnerability

Please **do not** open a public issue. Use GitHub's private vulnerability reporting: on the repository, go to **Security → Report a vulnerability**. You'll get a reply within a week.

## Scope

benchcard reads local benchmark files and writes images. The CLI makes no network requests. The GitHub Action calls the GitHub REST API with the workflow token, only for the repository it runs in. Reports about parsing untrusted files (crashes, path issues) and about the Action's token use are especially welcome.

## Supported versions

Security fixes are released for the latest minor version.
