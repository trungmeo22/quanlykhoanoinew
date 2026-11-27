import { addHours, parseISO } from 'date-fns';
import { HolterRecord } from '../types';

export const checkCollision = (
  newRecord: Partial<HolterRecord>,
  records: HolterRecord[],
  maxMachines: number,
  editingId: string | null
): HolterRecord[] => {
  if (!newRecord.scheduledDate) return [];
  const newStart = parseISO(newRecord.scheduledDate);
  if (isNaN(newStart.getTime())) return [];
  const newEnd = addHours(newStart, 24);
  
  const relevantRecords = records.filter(r => 
    (r.status === 'Chưa lắp' || r.status === 'Đang lắp') && 
    r.id !== editingId
  );
  
  // Create events for sweep-line algorithm
  const events: { time: Date; type: 'start' | 'end'; record: HolterRecord | 'new' }[] = [];
  
  // Add new record events
  events.push({ time: newStart, type: 'start', record: 'new' });
  events.push({ time: newEnd, type: 'end', record: 'new' });
  
  // Add existing records that overlap with the new record's window
  relevantRecords.forEach(r => {
    if (!r.scheduledDate) return;
    const start = parseISO(r.scheduledDate);
    if (isNaN(start.getTime())) return;
    const end = addHours(start, 24);
    
    // We only care about records that have any overlap with the new record's 24h window
    if (newStart < end && newEnd > start) {
      events.push({ time: start, type: 'start', record: r });
      events.push({ time: end, type: 'end', record: r });
    }
  });
  
  // Sort events by time
  // If times are equal, 'end' comes before 'start' to allow back-to-back scheduling
  events.sort((a, b) => {
    const diff = a.time.getTime() - b.time.getTime();
    if (diff !== 0) return diff;
    if (a.type === 'end' && b.type === 'start') return -1;
    if (a.type === 'start' && b.type === 'end') return 1;
    return 0;
  });
  
  let currentConcurrent = 0;
  const activeRecords = new Set<HolterRecord | 'new'>();
  const resultCollisionRecords = new Set<HolterRecord>();
  let collisionInNewInterval = false;

  for (const event of events) {
    if (event.type === 'start') {
      currentConcurrent++;
      activeRecords.add(event.record);
      
      // If we exceed maxMachines AND the new record is one of the active ones,
      // then we have a collision for the new record.
      if (currentConcurrent > maxMachines && activeRecords.has('new')) {
        collisionInNewInterval = true;
        activeRecords.forEach(r => {
          if (r !== 'new') resultCollisionRecords.add(r);
        });
      }
    } else {
      currentConcurrent--;
      activeRecords.delete(event.record);
    }
  }
  
  return collisionInNewInterval ? Array.from(resultCollisionRecords) : [];
};
