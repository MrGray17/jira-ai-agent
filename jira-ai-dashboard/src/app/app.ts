import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TriageService, TriageLog, NotificationRecord } from './triage';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './app.html',
  styleUrls: ['./app.css']
})
export class AppComponent implements OnInit, OnDestroy {
  private triageService = inject(TriageService);

  // App UI State array holding our triage cards
  logs: TriageLog[] = [];
  notifications: { ticketKey: string; summary: string; category: string; risk: string; timestamp: string }[] = [];
  notifyStatus = new Map<string, NotificationRecord[]>();

  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private POLL_MS = 10000;
  private knownKeys = new Set<string>();
  private audioContext: AudioContext | null = null;

  ngOnInit(): void {
    this.fetchData();
    this.requestNotificationPermission();

    // Auto-poll for new anomalies
    this.pollInterval = setInterval(() => this.fetchData(), this.POLL_MS);
  }

  ngOnDestroy(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
    }
  }

  requestNotificationPermission(): void {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  fetchData(): void {
    this.triageService.getTriageLogs().subscribe({
      next: (data) => {
        const previousKeys = new Set(this.logs.map(l => l.ticketKey));
        this.logs = data;

        // Detect newly arrived tickets (anomalies)
        const fresh = data.filter(l => !previousKeys.has(l.ticketKey) && !this.knownKeys.has(l.ticketKey));
        fresh.forEach(log => this.knownKeys.add(log.ticketKey));

        if (fresh.length > 0) {
          fresh.forEach(log => this.triggerAlert(log));
        }
      },
      error: (err) => {
        console.error('Failed to reach the backend engine:', err);
      }
    });

    this.triageService.getNotifications().subscribe({
      next: (records) => {
        this.notifyStatus.clear();
        records.forEach(r => {
          const list = this.notifyStatus.get(r.ticket_key) || [];
          list.push(r);
          this.notifyStatus.set(r.ticket_key, list);
        });
      },
      error: (err) => {
        console.error('Failed to fetch notification status:', err);
      }
    });
  }

  triggerAlert(log: TriageLog): void {
    const isCritical = log.aiResponse.category === 'SECURITY_ALERT' || log.aiResponse.risk === 'HIGH';

    // In-app popup notification
    this.notifications.unshift({
      ticketKey: log.ticketKey,
      summary: log.summary,
      category: log.aiResponse.category,
      risk: log.aiResponse.risk,
      timestamp: new Date().toISOString()
    });
    if (this.notifications.length > 5) {
      this.notifications.pop();
    }

    // Browser desktop notification
    if ('Notification' in window && Notification.permission === 'granted') {
      const icon = isCritical
        ? 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#ff1e56"/><text x="32" y="42" font-size="32" text-anchor="middle" fill="#fff" font-family="monospace">!</text></svg>')
        : undefined;
      const n = new Notification(`[ANOMALY] ${log.ticketKey}`, {
        body: `${log.aiResponse.category} // ${log.aiResponse.risk} — ${log.summary}`,
        icon: icon,
        tag: log.ticketKey,
        requireInteraction: isCritical
      });
      n.onclick = () => window.focus();
    }

    // Audible alert for critical anomalies
    if (isCritical) {
      this.playAlertSound();
    }
  }

  playAlertSound(): void {
    try {
      if (!this.audioContext) {
        this.audioContext = new AudioContext();
      }
      const ctx = this.audioContext;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      const beep = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.2, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
      };
      beep(880, 0, 0.15);
      beep(660, 0.2, 0.2);
    } catch (err) {
      console.error('Audio alert failed:', err);
    }
  }

  dismissNotification(index: number): void {
    this.notifications.splice(index, 1);
  }

  manualSync(): void {
    this.fetchData();
  }
}
