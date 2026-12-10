# Docs

## How it works

The end-to-end flow from picking a certificate PDF, through automatic extraction and staff review, to confirmed conditions used by other applications.

![How it works](Condition_Repository_Flow.svg)

## Data flows

The components (condition-web, condition-api, condition-cron, PostgreSQL), the shared services and Azure services they use, and the applications that consume the conditions, grouped into trust zones. Every numbered connection, the data held, where credentials are kept and data residency are described in [Data_Flows.md](Data_Flows.md).

![Data flows](Condition_Repository_Data_Flow.svg)