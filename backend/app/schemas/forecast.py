"""Pydantic schemas for Academic Pressure Forecast (Module F)."""

from typing import List, Optional

from pydantic import BaseModel


class PressureBreakdownItemOut(BaseModel):
    kind: str  # 'due_today' | 'due_soon' | 'must_attend' | 'heavy_day'
    points: float
    label: str
    course: Optional[str] = None


class ForecastClassOut(BaseModel):
    course: str
    start: str
    end: str


class ForecastDeadlineOut(BaseModel):
    id: int
    course: Optional[str] = None
    title: str
    kind: str
    due_at: str
    status: str  # 'not_submitted' | 'on_time' | 'late' | 'excused' | 'done' | 'pending'
    source: str  # 'assignment' | 'notice'


class ForecastDayOut(BaseModel):
    date: str
    day_type: str  # 'working' | 'weekend' | 'holiday'
    holiday_label: Optional[str] = None
    level: int     # 0 | 1 | 2 | 3
    level_label: str  # 'none' | 'low' | 'medium' | 'high'
    score: float
    must_attend: bool
    class_count: int
    deadline_count: int
    breakdown: List[PressureBreakdownItemOut]
    classes: List[ForecastClassOut]
    deadlines: List[ForecastDeadlineOut]


class HeaviestWeekOut(BaseModel):
    start: str
    end: str
    score: float


class ForecastSummaryOut(BaseModel):
    deadline_count: int
    heaviest_week: HeaviestWeekOut
    must_attend_days: List[str]


class MonthlyForecastOut(BaseModel):
    month: str
    generated_at: str
    days: List[ForecastDayOut]
    summary: ForecastSummaryOut
