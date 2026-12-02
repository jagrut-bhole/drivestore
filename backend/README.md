
## Project Architecture

| Layer        | Responsibility                                             |
|--------------|------------------------------------------------------------|
| `routes`     | Define endpoints, HTTP methods, hooks, and schemas         |
| `controller` | Extract request data and send responses                    |
| `service`    | Handle business logic and business rules                   |
| `repository` | Handle Prisma queries and database operations              |
| `schema`     | Define Zod validation schemas                              |
| `types`      | Define TypeScript types                                    |
| `plugins`    | Manage Fastify plugins and shared infrastructure           |
| `middleware` | Handle authentication, authorization, and request context  |
| `config`     | Manage environment variables and application configuration |


