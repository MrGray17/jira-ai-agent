import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface TriageLog {
  ticketKey: string;
  summary: string;
  aiResponse: {
    category: 'BUG' | 'FEATURE_REQUEST' | 'SECURITY_ALERT';
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
    justification: string;
  };
  timestamp: string;
}

export interface NotificationRecord {
  id: number;
  ticket_key: string;
  customer_email: string;
  message: string;
  channel: string;
  type: string;
  status: string;
  sent_at: string;
}

@Injectable({
  providedIn: 'root'
})
export class TriageService {
  private http = inject(HttpClient);
  
  // Use relative URL for same-origin, or configure via environment
  private apiUrl = 'http://localhost:3000/api/triage-logs';
  private notificationsUrl = 'http://localhost:3000/api/notifications';

  getTriageLogs(): Observable<TriageLog[]> {
    return this.http.get<TriageLog[]>(this.apiUrl);
  }

  getNotifications(): Observable<NotificationRecord[]> {
    return this.http.get<NotificationRecord[]>(this.notificationsUrl);
  }
}