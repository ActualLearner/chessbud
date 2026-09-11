# Database: PostgreSQL on Supabase via SQLModel

We chose PostgreSQL hosted on Supabase (free tier) as the database, accessed via SQLModel. SQLModel was chosen over raw SQLAlchemy because it unifies the DB schema definition, Pydantic validation model, and type annotations into a single class — reducing boilerplate and eliminating an entire class of schema/model drift bugs. This fits our strict typing discipline.
