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
  const newEnd = addHours(newStart, 24);
  
  const relevantRecords = records.filter(r => 
    (r.status === 'Chưa lắp' || r.status === 'Đang lắp') && 
    r.id !== editingId
  );
  
  const overlapping = relevantRecords.filter(r => {
    const existingStart = parseISO(r.scheduledDate);
    const existingEnd = addHours(existingStart, 24);
    return newStart < existingEnd && newEnd > existingStart;
  });
  
  return overlapping.length >= maxMachines ? overlapping : [];
};
