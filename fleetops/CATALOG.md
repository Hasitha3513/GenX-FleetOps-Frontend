# Vehicle and equipment classification

## Register an asset

1. In Settings, select the group, category and family. Use **Manage levels** to insert additional levels between the family and plant type. For instance, add Mobility to Excavator and assign Tracks or Wheels to every type. Repeat for more levels. Use Move up to change order. Removing a level preserves its types.
2. Select a type card or open **Brands & models**. Add a brand for that type, then a model under the brand. Edit or pause entries here. Matching names in other types have separate records. Changes to a linked name update the label on existing assets. The number and operational links stay intact.
3. In Master Plant, choose Register asset. Follow the classification and choose an active brand and model. Optionally record trim and model year. Site allocation is available after registration. Use the same filters in the register and export the visible rows.
4. Exact existing make/model labels link automatically on upgrade. Review Unlinked records using Edit / allocate. A legacy label can be retained without choosing a model. Check the actual nameplate before linking an uncertain model.

## Load additional data

Use **Bulk model import & export** to export the three-column list, edit it and load the CSV. Supply existing numbering prefixes, one row per type, brand and model. New brands and models are added. Repeated matches are skipped. An unknown prefix or an invalid row rejects the batch. Use Settings backup to retain IDs, availability, levels and operational records.

```csv
prefix,brand,model
TE,Komatsu,PC210LC-11
WE,Volvo,EW160E
JC,Metso,Nordberg C106
```

The starter data contains illustrative model families, configurations and individual models across the 127 default types. Some commercial vehicle labels describe chassis and body combinations. Verify exact designations, model years and local availability before field use. There is no online lookup or automatic supplier sync. The catalog is local to this browser.

## Research and scope

- [Sri Lanka DMT vehicle classes](https://www.dmt.gov.lk/driving-licence/vehicle-classes) describe driver licensing. Fleet equipment names alone cannot establish a licence class.
- [European Commission vehicle categories](https://road-safety.transport.ec.europa.eu/eu-road-safety-policy/priorities/safe-vehicles/vehicle-categories_en) illustrate road vehicle groupings. The operational hierarchy keeps trailers, motorcycles and passenger and goods vehicles distinguishable.
- [ISO 6165:2022](https://www.iso.org/standard/77616.html) informs the earthmoving terminology. Custom families and local plant prefixes are company settings.
- [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/Home) provides an example of make and model lookups by vehicle type. Year and trim are asset details here.
- Representative manufacturer references include [Toyota Hiace](https://www.toyota.lk/vehicle-model/hiace/), [Caterpillar M320](https://www.cat.com/en_US/products/new/equipment/excavators/wheel-excavators/126923.html), [Volvo EW160E](https://www.volvoce.com/en-us/products/excavators/ew160e/), [Metso C106](https://www.metso.com/portfolio/nordberg-c-series/nordberg-c106/), [Ammann batch plants](https://www.ammann.com/en-US/plants/asphalt-plants/batch-asphalt-mixing/) and [Liebherr Mobilmix](https://www.liebherr.com/en-int/n/liebherr-mobilmix-concrete-batching-plants-for-more-efficiency-and-mobility-230784-3935641).
