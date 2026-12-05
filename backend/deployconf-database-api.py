import uuid, shutil, uvicorn
from sqlalchemy import text
from fastapi import (
    FastAPI,
    HTTPException,
    Depends,
    status,
    Response
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import (
    BaseModel,
    EmailStr,
    Field
)
from sqlalchemy.orm import (
    Session
)
from database import (
    BASE,
    LocalSessionHandler,
    database_engine,
    ModelOfAttendees
)
from datetime import datetime, timezone
from sqlalchemy.exc import IntegrityError



BASE.metadata.create_all(bind = database_engine)



class CreateAttendeeForm(BaseModel):
    
    attendeeFullName: str = Field(..., min_length=2, max_length=120)
    
    attendeeEmail: EmailStr
    
    attendeeTechRole: str = Field(..., min_length=2, max_length=80)





class DConfAPIResponse(BaseModel):
    
    gen_reg_ID: str

    attendeeFullName: str

    attendeeEmail: str

    attendeeTechRole: str

    confirmationMessage: str


DeployConfApp = FastAPI(
    title="DeployConf API",

    description="Backend microservice for DeployConf registration",
    
    version="1.0.0", # Version number
)


DeployConfApp.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)




def call_up_database():

    database = LocalSessionHandler()

    try:

        yield database
    
    finally:

        database.close()



@DeployConfApp.get(
    "/api/health",
    status_code=status.HTTP_200_OK,
    responses = {
        200: {
            "description": "All backend dependencies operational"
        },

        503: {
            "description": "Service degraded — database or infrastructure failure"
        }
    }
)


def run_health_test(
    test_response: Response,
    database: Session = Depends(call_up_database)
):
    # Deep health check endpoint for AWS Application Load Balancer
    # Verifies live database connectivity and adequate container disk space    

    health_test_report = {
        "status": "healthy",
        "service": "deployconf-backend",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "checks": {}
    }

    isSystemStable = True

    # test database connection...
    try:

        database.execute(text("SELECT 1"))

        health_test_report["checks"]["database"] = "CONNECTED"

    except Exception as database_connection_error:

        health_test_report["checks"]["database"] = f"CRITICAL: Connection dropped ({str(database_connection_error)})"

        isSystemStable = False


    # test container storage...
    try:

        total_storage, used_storage, free_storage = shutil.disk_usage("/")

        free_storage_in_GB = free_storage / (2**30)


        if free_storage_in_GB < 0.25:

            health_test_report["checks"]["disk_space"] = f"CRITICAL: Low storage ({free_storage_in_GB:.2f} GB free)"

            isSystemStable = False

        else:

            health_test_report["checks"]["disk_space"] = f"OK ({free_storage_in_GB:.2f} GB free)"

    except Exception:
        health_test_report["checks"]["disk_space"] = "WARNING: Unable to query filesystem storage"


    if not isSystemStable:

        health_test_report["status"] = "unhealthy"
        
        test_response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return health_test_report






@DeployConfApp.post(
    "/api/register-for-conference",
    response_model = DConfAPIResponse,
    status_code = status.HTTP_201_CREATED
)
# Registers an attendee and stores their manifest in PostgreSQL
def attendee_registration(
    payload: CreateAttendeeForm,
    database: Session = Depends(call_up_database)
):
    # id generation
    att_ID = f"DConf-{uuid.uuid4().hex[:6].upper()}"

    attendee_details = ModelOfAttendees(
        
        reg_id = att_ID,
        
        name = payload.attendeeFullName.strip(),

        email_add = payload.attendeeEmail.lower().strip(),

        tech = payload.attendeeTechRole.strip(),
    )


    try:

        database.add(attendee_details)

        database.commit()

        database.refresh(attendee_details)

    except IntegrityError: # IntegrityError will occur if the email is already in the database

        database.rollback()

        
        raise HTTPException(
            
            status_code = status.HTTP_409_CONFLICT,

            detail = "email is already registered in the cluster", # send this info back to app.js to display on the UI
        )

    except Exception as e: # if any other erros occur, alert app.js
        
        database.rollback()

        raise HTTPException(
            status_code = status.HTTP_500_INTERNAL_SERVER_ERROR,

            detail = "database connection error — failed to apply manifest"
        )





    return DConfAPIResponse(
        gen_reg_ID = attendee_details.reg_id,

        attendeeFullName = attendee_details.name,
    
        attendeeEmail = attendee_details.email_add,
    
        attendeeTechRole = attendee_details.tech,
        
        confirmationMessage = "Registration applied successfully"
    )





if __name__ == '__main__':

    uvicorn.run(
        DeployConfApp,
        host = "0.0.0.0",
        port = 3892
    )




