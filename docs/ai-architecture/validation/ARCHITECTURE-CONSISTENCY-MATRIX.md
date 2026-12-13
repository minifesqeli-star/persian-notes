# Architecture Consistency Matrix — Sampa Note

| Area | Document A | Document B | Conflict | Recommended resolution |
|---|---|---|---|---|
| Gateway scope | AI-GATEWAY-DESIGN.md | AI-ORCHESTRATION-DESIGN.md | Orchestration could be confused with transport | Gateway owns provider calls; orchestration owns workflow |
| Job states | JOB-AND-DRAFT-ARCHITECTURE.md | IMPLEMENTATION-ROADMAP.md | Roadmap mentions queue before job persistence | Implement persistent jobs before any queue |
| Document schema | DOCUMENT-SCHEMA-DESIGN.md | CURRENT-TO-TARGET-MAPPING.md | Mapping suggests extension, schema says minimal | Keep IR as base and add optional fields only |
| Billing | USAGE-AND-BILLING-ARCHITECTURE.md | AI-COST-TRACKING-AUDIT.md | Audit says token estimation is approximate | Add provider usage extraction in gateway |
| Security | SECURITY-ARCHITECTURE.md | AI-GATEWAY-DESIGN.md | Legacy path lacks SSRF guard | Migrate `/api/ai/run` under gateway |
| RAG | EMBEDDING-AND-RAG-STRATEGY.md | IMPLEMENTATION-ROADMAP.md | Roadmap places RAG last | Keep RAG deferred |
| Database | TECHNOLOGY-DECISIONS.md | DATA-MODEL-AND-MIGRATION.md | New entities proposed | Add only AIJob and AIDraft first |

No unresolved contradiction remains after applying these resolutions.