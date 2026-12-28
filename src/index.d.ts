import type {Object3D} from 'three';
export type Emotion='neutral'|'happy'|'sad'|'angry'|'surprised'|'relaxed';
export type AvatarState='idle'|'listening'|'thinking'|'speaking';
export type Expression='happy'|'sad'|'angry'|'surprised'|'relaxed'|'blink'|'aa';
export type FaceFrame=Record<Expression,number>;
export type Reply={text:string,emotion:Emotion,intensity:number};
export type ConversationTurn={role:'user'|'assistant',text:string};
export const EMOTIONS:readonly Emotion[];
export const STATES:readonly AvatarState[];
export const EXPRESSIONS:readonly Expression[];
export class AvatarRuntime {
 state:AvatarState; emotion:Emotion; intensity:number;
 setState(state:AvatarState):void;
 setEmotion(emotion:Emotion,intensity?:number):void;
 setMouth(value:number):void;
 update(deltaSeconds:number):FaceFrame;
}
export interface AvatarAdapter {
 scene:Object3D; kind:'VRM'|'GLB'|'Proxy'; name:string;
 capabilities:Expression[]; clips:string[]; hasHead:boolean;
 playClip(name:string):boolean;
 apply(values:Partial<FaceFrame>,state:AvatarState,elapsedSeconds:number,deltaSeconds?:number):void;
 dispose():void;
}
export function validateMessage(value:unknown):string;
export function normalizeReply(value:unknown):Reply;
export function mockReply(message:string, language?:CompanionProfile["language"]):Reply;
export function validateGLB(input:ArrayBuffer|Uint8Array):true;
export function resolveMorphs(dict?:Record<string,number>):Partial<Record<Expression,number[]>>;
export function inspectGLB(input:ArrayBuffer|Uint8Array):Record<string,unknown>;
export function createMorphDriver(scene:Object3D):{capabilities:Expression[];apply(values:Partial<FaceFrame>):void};
export function loadAvatarFile(file:File):Promise<AvatarAdapter>;
export function createProxyAvatar():AvatarAdapter;
export type ProviderId = 'mock' | 'grok';
export interface ProviderInfo { id: ProviderId; label: string; requiresServer: boolean }
export function listProviders(): ProviderInfo[];
export function askProvider(message: string, options?: {
  mode?: ProviderId;
  history?: ConversationTurn[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  profile?: Partial<CompanionProfile>;
}): Promise<Reply>;
export function makeGrokRequest(message:string,history?:ConversationTurn[],profile?:Partial<CompanionProfile>):Record<string,unknown>;
export function parseGrokResult(response:unknown):Reply;

export function selectLocalVoice(voices:SpeechSynthesisVoice[],lang:string):SpeechSynthesisVoice|null;

export interface CompanionProfile {
  version: 1;
  name: string;
  language: 'ko' | 'ja' | 'en';
  personality: string;
  voiceEnabled: boolean;
  emotionScale: number;
}
export const DEFAULT_PROFILE: Readonly<CompanionProfile>;
export function normalizeProfile(input?: unknown): CompanionProfile;
export function parseProfile(json: string): CompanionProfile;
export function serializeProfile(profile: Partial<CompanionProfile>): string;

export type TaskState = 'queued' | 'running' | 'awaiting_review' | 'completed' | 'failed';
export type Task = Readonly<{
  id: string;
  requestId: string;
  title: string;
  state: TaskState;
  summary: string;
  revision: number;
  updatedAt: number;
}>;
export type TaskAction = 'start' | 'report' | 'accept' | 'fail';
export type TaskEvent = TaskAction | {type: TaskAction; expectedRevision?: number; summary?: string};
export interface DemoBridge {
  submit(input: {requestId: string; title: string}): Task;
  get(id: string): Task;
  advance(id: string, event: TaskEvent): Task;
  subscribe(listener: (task: Task) => void): () => void;
}
export function createDemoBridge(options?: {now?: () => number; idFactory?: () => string}): DemoBridge;
export function taskSignal(state: TaskState): {state: AvatarState; emotion: Emotion};
