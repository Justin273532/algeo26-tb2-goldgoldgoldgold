from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

class Schema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

class Status(Schema):
    version: int
    k: int
    tau: float
    reject_unknown: bool
    image_count: int
    subject_count: int
    rank: int
    eta: float
    eta_by_k: list[float]

class SubjectSummary(Schema):
    id: str
    count: int
    cover: str

class SubjectDetail(Schema):
    id: str
    images: list[str]

class RecognizeResult(Schema):
    subject_id: str
    match_image: str
    distance: float
    recognized: bool
    tau: float
    reject_unknown: bool
    k: int
    eta: float
    time_ms: float

class AddResult(Schema):
    subject_id: str
    added: int
    status: Status

class Eigenface(Schema):
    index: int
    sigma: float
    image: str

class EigenfaceGallery(Schema):
    mean_face: str
    items: list[Eigenface]

class SettingsIn(Schema):
    k: int
    tau: float
    reject_unknown: bool