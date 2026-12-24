CREATE TABLE `product_bundles` (
	`product_id` text PRIMARY KEY NOT NULL,
	`qty` integer NOT NULL,
	`price` real NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "product_bundles_qty_check" CHECK("product_bundles"."qty" >= 2),
	CONSTRAINT "product_bundles_price_check" CHECK("product_bundles"."price" > 0)
);
