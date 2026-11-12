ALTER TABLE `abono` ADD `tasa_bs_usd` real;--> statement-breakpoint
ALTER TABLE `factura` ADD `tasa_bs_usd` real;--> statement-breakpoint
UPDATE `factura`
SET `tasa_bs_usd` = (
  SELECT `tasa_cambio`.`tasa_bs_usd`
  FROM `tasa_cambio`
  WHERE `tasa_cambio`.`id` = `factura`.`tasa_id`
)
WHERE `tasa_bs_usd` IS NULL;--> statement-breakpoint
UPDATE `abono`
SET `tasa_bs_usd` = (
  SELECT `tasa_cambio`.`tasa_bs_usd`
  FROM `tasa_cambio`
  WHERE `tasa_cambio`.`id` = `abono`.`tasa_id`
)
WHERE `tasa_bs_usd` IS NULL;