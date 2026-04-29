import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';

@Component({
  selector: 'app-interview',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <h1 class="page-title mb-1">AI Interview Studio</h1>
    <p class="small-muted">Select a job, review tailored AI preparation, and practice with the chatbot.</p>

    <div class="row g-3 interview-layout">
      <div class="col-xl-2 col-lg-3">
        <div class="card p-3 sidebar-list sticky-panel">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h5 class="mb-0">Jobs</h5>
            <button class="btn btn-sm btn-outline-primary" (click)="collapsed=!collapsed">{{ collapsed ? 'Expand' : 'Collapse' }}</button>
          </div>
          <button class="sidebar-item" [class.active]="selected?.id===app.id" *ngFor="let app of apps" (click)="select(app)">
            <strong>{{ collapsed ? app.role_title.slice(0,12)+'...' : app.role_title }}</strong>
            <div class="small-muted" *ngIf="!collapsed">{{ app.company }}</div>
          </button>
          <p class="small-muted" *ngIf="!apps.length">Add jobs first in Applications.</p>
        </div>
      </div>

      <div class="col-xl-5 col-lg-5">
        <div class="card p-4" *ngIf="selected; else chooseJob">
          <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
            <div>
              <h4>{{ selected.role_title }}</h4>
              <p class="small-muted">{{ selected.company }}</p>
            </div>
            <button class="btn btn-sm btn-outline-primary" (click)="regenerateGuide()" [disabled]="loadingGuide">
              {{ loadingGuide ? 'Generating...' : 'Regenerate AI Guide' }}
            </button>
          </div>
          <div class="d-flex gap-2 flex-wrap mb-3">
            <button class="btn btn-sm" [class.btn-primary]="tab==='questions'" [class.btn-outline-primary]="tab!=='questions'" (click)="tab='questions'">Interview Questions</button>
            <button class="btn btn-sm" [class.btn-primary]="tab==='skills'" [class.btn-outline-primary]="tab!=='skills'" (click)="tab='skills'">Skills to Know</button>
            <button class="btn btn-sm" [class.btn-primary]="tab==='resume'" [class.btn-outline-primary]="tab!=='resume'" (click)="tab='resume'">Resume Improvements</button>
          </div>
          <div *ngIf="tab==='questions'">
            <h5>Tailored Interview Questions</h5>
            <p class="small-muted">These are generated from the job description and your profile/resume.</p>
            <ol class="ai-text"><li *ngFor="let q of questions">{{ q }}</li></ol>
          </div>
          <div *ngIf="tab==='skills'">
            <h5>Skills / Terminology to Know</h5>
            <p class="small-muted">These are based on the exact job description.</p>
            <span class="chip me-2 mb-2" *ngFor="let t of terminology">{{ t }}</span>
          </div>
          <div *ngIf="tab==='resume'">
            <h5>Resume Improvements</h5>
            <p class="small-muted">These recommendations compare your profile/resume experience with the job description.</p>
            <div class="ai-text enhanced-text" [innerHTML]="formatMessage(guide?.resume_improvements || '')"></div>
          </div>
        </div>
        <ng-template #chooseJob><div class="card p-4 text-center"><p class="small-muted mb-0">Choose a job from the sidebar.</p></div></ng-template>
      </div>

      <div class="col-xl-5 col-lg-4">
        <div class="card card-glow p-4 chat-card sticky-panel">
          <h4>Interview Chatbot</h4>
          <p class="small-muted" *ngIf="!selected">Select a job first.</p>
          <p class="small-muted" *ngIf="selected">This chatbot only helps you practice interview questions for {{ selected.role_title }}.</p>
          <div class="message-box interview-message-box mb-3" *ngIf="selected">
            <div *ngFor="let m of chat" class="bubble" [class.me]="m.sender==='user'" [class.them]="m.sender==='ai'"><div [innerHTML]="formatMessage(m.content)"></div></div>
          </div>
          <div class="d-flex gap-2 mb-2" *ngIf="selected">
            <button class="btn btn-sm btn-outline-primary" (click)="quickStart()">Let's start</button>
            <button class="btn btn-sm btn-outline-primary" (click)="chatText='Can you repeat the current question?'">Repeat question</button>
          </div>
          <textarea class="form-control mb-2 chat-input" rows="4" [(ngModel)]="chatText" placeholder="Type your answer or say: let's start" [disabled]="!selected"></textarea>
          <button class="btn btn-primary w-100" (click)="sendChat()" [disabled]="!selected || sending">{{ sending ? 'Thinking...' : 'Send' }}</button>
        </div>
      </div>
    </div>
  `
})
export class InterviewComponent implements OnInit {
  apps: any[] = [];
  selected: any = null;
  guide: any = null;
  questions: string[] = [];
  terminology: string[] = [];
  chat: any[] = [];
  chatText = '';
  tab = 'questions';
  collapsed = false;
  loadingGuide = false;
  sending = false;
  constructor(private api: ApiService) {}
  ngOnInit() { this.api.applications().subscribe(a => { this.apps = a; if (a.length) this.select(a[0]); }); }
  select(app: any) { this.selected = app; this.tab = 'questions'; this.loadGuide(false); this.loadChat(); }
  loadGuide(refresh: boolean) { if (!this.selected) return; this.loadingGuide = true; this.api.getGuide(this.selected.id, refresh).subscribe({ next: g => { this.guide = g; try { this.questions = JSON.parse(g.questions || '[]'); } catch { this.questions = []; } try { this.terminology = JSON.parse(g.terminology || '[]'); } catch { this.terminology = []; } this.loadingGuide = false; }, error: () => this.loadingGuide = false }); }
  regenerateGuide() { this.loadGuide(true); }
  loadChat() { if (!this.selected) return; this.api.getInterviewChat(this.selected.id).subscribe(c => this.chat = c); }
  quickStart() { this.chatText = "let's start"; this.sendChat(); }
  sendChat() { if (!this.chatText.trim() || !this.selected) return; const t = this.chatText; this.chatText = ''; this.sending = true; this.api.sendInterviewChat(this.selected.id, t).subscribe({ next: () => { this.api.getInterviewChat(this.selected.id).subscribe(c => { this.chat = c; this.sending = false; }); }, error: () => this.sending = false }); }
  formatMessage(text: string) { if (!text) return ''; let safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/^#{1,6}\s*/gm, '').replace(/^[-•]\s+(.*)$/gm, '<li>$1</li>').replace(/\n/g, '<br>'); safe = safe.replace(/(<li>.*?<\/li>)/gs, '<ul>$1</ul>'); return safe; }
}
