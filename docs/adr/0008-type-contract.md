# Full-stack type contract: openapi-typescript

FastAPI automatically generates an OpenAPI schema from Python type annotations. We use `openapi-typescript` to generate TypeScript types from that schema at build time. This gives us compile-time safety across the full stack with zero manual type duplication. The alternative (writing TypeScript types by hand and keeping them in sync) was rejected because type drift is a category of bug we want the compiler to eliminate entirely, consistent with our strict typing discipline.
