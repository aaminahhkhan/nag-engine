import {EventQueue,type EventSender,type QueueStorage,type QueuedEvent} from './eventQueue';

const accountIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const accountEventKey=(owner:string)=>'@lifequest/account-event-queue/v1/'+owner;

export class AccountEventQueues {
  private readonly queues=new Map<string,EventQueue>();
  constructor(private readonly storage:QueueStorage,
    private readonly send:(owner:string,event:QueuedEvent)=>ReturnType<EventSender>){}
  forOwner(owner:string):EventQueue{
    if(!accountIdPattern.test(owner))throw new Error('A valid signed-in account is required.');
    let queue=this.queues.get(owner);
    if(!queue){
      queue=new EventQueue({storage:this.storage,storageKey:accountEventKey(owner),strictStorage:true,sender:event=>this.send(owner,event)});
      this.queues.set(owner,queue);
    }
    return queue;
  }
}
