from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_current_driver, get_db, require_fleet_admin
from app.gps.simulator import record_position
from app.models import Driver, GPSLocation, User, Vehicle
from app.services.serializers import gps_to_dict
from datetime import datetime, timezone
from pydantic import BaseModel, Field
from app.websocket.manager import manager

router = APIRouter()

class GPSUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    speedKmh: float = Field(default=0, ge=0, le=250)
    heading: float = Field(default=0, ge=0, le=360)

# Vehicles with no live signal in the seed data (mirrors the frontend mock:
# offline vehicles report no position).
_NO_SIGNAL_STATUSES = {"offline"}


def _trackable_vehicles(db: Session) -> list[Vehicle]:
    return [v for v in db.query(Vehicle).all() if v.status not in _NO_SIGNAL_STATUSES]


@router.get("/my-vehicle")
def gps_my_vehicle(
    db: Session = Depends(get_db),
    driver: Driver = Depends(get_current_driver),
):
    """Current position for the authenticated driver's assigned vehicle only."""
    if not driver.assigned_vehicle_id:
        raise HTTPException(status_code=404, detail="No vehicle is assigned to this driver")
    vehicle = db.query(Vehicle).filter(Vehicle.id == driver.assigned_vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Assigned vehicle was not found")
    if vehicle.status in _NO_SIGNAL_STATUSES:
        raise HTTPException(status_code=404, detail="Assigned vehicle has no live GPS signal")
    loc = record_position(db, vehicle)
    return gps_to_dict(loc, vehicle.code)


@router.get("/vehicles")
def gps_all_vehicles(db: Session = Depends(get_db), _admin: User = Depends(require_fleet_admin)):
    """Current simulated position for every trackable vehicle."""
    result = []
    for vehicle in _trackable_vehicles(db):
        loc = record_position(db, vehicle)
        result.append(gps_to_dict(loc, vehicle.code))
    return result


@router.get("/vehicles/{vehicle_code}")
def gps_one_vehicle(vehicle_code: str, db: Session = Depends(get_db), _admin: User = Depends(require_fleet_admin)):
    vehicle = db.query(Vehicle).filter(Vehicle.code == vehicle_code).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail=f"Vehicle '{vehicle_code}' not found")
    if vehicle.status in _NO_SIGNAL_STATUSES:
        raise HTTPException(status_code=404, detail=f"Vehicle '{vehicle_code}' has no live GPS signal")
    loc = record_position(db, vehicle)
    return gps_to_dict(loc, vehicle.code)


@router.get("/history/{vehicle_code}")
def gps_history(vehicle_code: str, limit: int = 50, db: Session = Depends(get_db), _admin: User = Depends(require_fleet_admin)):
    vehicle = db.query(Vehicle).filter(Vehicle.code == vehicle_code).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail=f"Vehicle '{vehicle_code}' not found")

    rows = (
        db.query(GPSLocation)
        .filter(GPSLocation.vehicle_id == vehicle.id)
        .order_by(GPSLocation.timestamp.desc())
        .limit(limit)
        .all()
    )
    return [gps_to_dict(r, vehicle.code) for r in rows]


@router.get("/locations")
def gps_locations_alias(db: Session = Depends(get_db), _admin: User = Depends(require_fleet_admin)):
    """Alias matching the existing frontend gpsService.getVehicleLocations()
    call path (`/gps/locations`). Same data as GET /gps/vehicles."""
    return gps_all_vehicles(db)
@router.post("/update")
async def update_driver_location(
    payload: GPSUpdate,
    db: Session = Depends(get_db),
    driver: Driver = Depends(get_current_driver),
):
    # Check vehicle assignment
    if not driver.assigned_vehicle_id:
        raise HTTPException(
            status_code=404,
            detail="No vehicle assigned to this driver"
        )

    vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.id == driver.assigned_vehicle_id)
        .first()
    )

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Assigned vehicle not found"
        )

    # Save actual GPS coordinates
    location = GPSLocation(
        vehicle_id=vehicle.id,
        latitude=payload.lat,
        longitude=payload.lng,
        speed_kmh=payload.speedKmh,
        heading=payload.heading,
        acceleration_ms2=0,
        source="live",
        timestamp=datetime.now(timezone.utc),
    )

    db.add(location)
    db.commit()
    db.refresh(location)

    # Broadcast to Fleet Manager dashboard
    await manager.broadcast(
        "gps_update",
        gps_to_dict(location, vehicle.code)
    )

    return {
        "message": "GPS updated successfully",
        "driverId": driver.code,
        "vehicleId": vehicle.code,
        "latitude": location.latitude,
        "longitude": location.longitude,
        "source": "live"
    }