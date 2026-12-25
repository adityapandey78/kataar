CREATE TABLE "empty_searches" (
	"day" date NOT NULL,
	"words" text NOT NULL,
	"city" text NOT NULL,
	"kind" text NOT NULL,
	"times" integer NOT NULL,
	CONSTRAINT "empty_searches_day_words_city_kind_pk" PRIMARY KEY("day","words","city","kind"),
	CONSTRAINT "empty_searches_times" CHECK ("empty_searches"."times" > 0)
);
--> statement-breakpoint
CREATE TABLE "search_days" (
	"day" date PRIMARY KEY NOT NULL,
	"asked" integer NOT NULL,
	"found_nothing" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "all_ages" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "end_is_guess" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "holds" ADD COLUMN "from_explore" boolean DEFAULT false NOT NULL;