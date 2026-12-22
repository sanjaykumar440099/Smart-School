# Data model and migration boundaries

School migrations 20261221220000_transport_operations and 20261221232000_smart_tracking extend existing vehicles, drivers, routes and stops. StaffMember.transportUserId uniquely links an employee to a platform login within a tenant. TransportTrip holds daily schedule and resource IDs. TripRider snapshots stop sequence and name at dispatch planning. TripFix has a per-trip measured timestamp constraint. StaffRide, RideRequest and FleetRecord store staff allocations, parent workflows and vehicle records. File bytes are omitted from list responses.

Platform migrations 20261221220500_transport_navigation and 20261221235000_transport_features update the navigation revision and module catalog. The six new switches are assigned explicitly by the development seed. No global school enrollment in tracking.

Check active tenant count after migration. Restore from a tested backup to an isolated database before contemplating rollback. Never drop a live tenant to undo a feature. A GPS retention job and storage growth policy remain to be defined.
