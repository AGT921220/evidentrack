import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Picker } from '@react-native-picker/picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import Signature from 'react-native-signature-canvas';
import {
  Alert, FlatList, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View
} from 'react-native';

type Role = 'operations' | 'driver';
type TripStatus = 'pending' | 'assigned' | 'in_route' | 'arrived' | 'delivered' | 'incident' | 'at_risk';
type EventType = 'created' | 'assigned' | 'in_route' | 'arrived' | 'delivered' | 'incident';
type QueueActionType = 'CREATE_TRIP' | 'ASSIGN_TRIP' | 'STATUS' | 'POD' | 'INCIDENT';

type User = { id: number; name: string; role: Role; email: string };
type Customer = { id: number; name: string };
type Vehicle = { id: number; code: string; plate: string; type: string };
type TripEvent = { id: string; eventType: EventType; notes?: string; createdAt: string; lat?: number; lng?: number };
type Incident = { reason: string; note?: string; photo?: string; createdAt: string };
type PodEvidence = { signature: string; photos: string[]; notes: string; deliveredAt: string; lat: number; lng: number };
type Trip = {
  id: string; code: string; customerId: number; driverId?: number; vehicleId?: number; origin: string; destination: string;
  appointmentAt: string; estimatedFare: number; notes: string; status: TripStatus; evidenceOk: boolean; readyForBilling: boolean;
  events: TripEvent[]; incident?: Incident; pod?: PodEvidence;
};
type QueueAction = { id: string; type: QueueActionType; payload: any; createdAt: string };

const API_URL = 'http://127.0.0.1:8000/api';
const STORAGE_KEYS = { session: '@tms/session', data: '@tms/data', queue: '@tms/queue' };

const seedCustomers: Customer[] = [
  { id: 1, name: 'Retail Norte' }, { id: 2, name: 'Farmacia Central' }, { id: 3, name: 'Electro Mayorista' },
];
const seedUsers: User[] = [
  { id: 1, name: 'Coordinador Operaciones', role: 'operations', email: 'operations@demo.com' },
  { id: 2, name: 'Luis Mendoza', role: 'driver', email: 'luis@demo.com' },
  { id: 3, name: 'Ana Rojas', role: 'driver', email: 'ana@demo.com' },
  { id: 4, name: 'Marco Pineda', role: 'driver', email: 'marco@demo.com' },
  { id: 5, name: 'Sofia Paredes', role: 'driver', email: 'sofia@demo.com' },
  { id: 6, name: 'Diego Luna', role: 'driver', email: 'diego@demo.com' },
];
const seedVehicles: Vehicle[] = [
  { id: 1, code: 'UN-101', plate: 'ABC-123', type: 'Camioneta 3.5T' }, { id: 2, code: 'UN-102', plate: 'BCD-234', type: 'Camioneta 3.5T' },
  { id: 3, code: 'UN-103', plate: 'CDE-345', type: 'Camioneta 3.5T' }, { id: 4, code: 'UN-104', plate: 'DEF-456', type: 'Camioneta 3.5T' },
  { id: 5, code: 'UN-105', plate: 'EFG-567', type: 'Camioneta 3.5T' },
];

const makeSeedTrips = (): Trip[] => {
  const statuses: TripStatus[] = ['pending', 'pending', 'assigned', 'in_route', 'delivered', 'delivered', 'delivered', 'delivered', 'incident', 'incident', 'at_risk', 'at_risk'];
  return Array.from({ length: 12 }).map((_, i) => ({
    id: `${i + 1}`, code: `TRP-${String(i + 1).padStart(4, '0')}`, customerId: (i % 3) + 1, driverId: ((i % 5) + 2), vehicleId: (i % 5) + 1,
    origin: `CEDIS ${(i % 3) + 1}`, destination: `Sucursal ${(i % 6) + 1}`, appointmentAt: new Date(Date.now() + (i - 3) * 3600000).toISOString(),
    estimatedFare: 1200 + i * 115, notes: i > 9 ? 'En riesgo por ventana ajustada' : 'Entrega demo', status: statuses[i],
    evidenceOk: statuses[i] === 'delivered', readyForBilling: statuses[i] === 'delivered',
    events: [{ id: `E-${i}-1`, eventType: 'created', createdAt: new Date().toISOString(), notes: 'Viaje creado' }],
  }));
};

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [queue, setQueue] = useState<QueueAction[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [appointment, setAppointment] = useState(new Date());
  const [createForm, setCreateForm] = useState({ customerId: 1, origin: '', destination: '', fare: '0', notes: '' });
  const [podNotes, setPodNotes] = useState('');
  const [incidentReason, setIncidentReason] = useState('retraso');
  const [incidentNote, setIncidentNote] = useState('');
  const [signatureData, setSignatureData] = useState('');
  const [podPhotos, setPodPhotos] = useState<string[]>([]);

  useEffect(() => { bootstrap(); const unsub = NetInfo.addEventListener(s => setIsOnline(Boolean(s.isConnected))); return unsub; }, []);
  useEffect(() => { persistData(); }, [currentUser, trips, queue]);
  useEffect(() => { if (isOnline) { syncQueue(); } }, [isOnline]);

  const dashboard = useMemo(() => ({
    pending: trips.filter(t => t.status === 'pending' || t.status === 'assigned').length,
    inRoute: trips.filter(t => t.status === 'in_route' || t.status === 'arrived').length,
    delivered: trips.filter(t => t.status === 'delivered').length,
    incident: trips.filter(t => t.status === 'incident').length,
    billing: trips.filter(t => t.readyForBilling).length,
  }), [trips]);

  const selectedTrip = trips.find(t => t.id === selectedTripId) || null;
  const billingTrips = trips.filter(t => t.readyForBilling && t.evidenceOk);

  async function bootstrap() {
    const [sessionRaw, dataRaw, queueRaw] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.session), AsyncStorage.getItem(STORAGE_KEYS.data), AsyncStorage.getItem(STORAGE_KEYS.queue),
    ]);
    if (sessionRaw) setCurrentUser(JSON.parse(sessionRaw));
    if (dataRaw) setTrips(JSON.parse(dataRaw)); else setTrips(makeSeedTrips());
    if (queueRaw) setQueue(JSON.parse(queueRaw));
  }

  async function persistData() {
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.session, JSON.stringify(currentUser)),
      AsyncStorage.setItem(STORAGE_KEYS.data, JSON.stringify(trips)),
      AsyncStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(queue)),
    ]);
  }

  function addToQueue(type: QueueActionType, payload: any) {
    setQueue(q => [...q, { id: `${Date.now()}-${Math.random()}`, type, payload, createdAt: new Date().toISOString() }]);
  }

  async function syncQueue() {
    if (!queue.length || syncing) return;
    setSyncing(true);
    let rest = [...queue];
    for (const action of queue) {
      try {
        if (action.type === 'CREATE_TRIP') await fetch(`${API_URL}/trips`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.payload) });
        if (action.type === 'ASSIGN_TRIP') await fetch(`${API_URL}/trips/${action.payload.tripId}/assign`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.payload.body) });
        if (action.type === 'STATUS') await fetch(`${API_URL}/trips/${action.payload.tripId}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.payload.body) });
        if (action.type === 'POD') await fetch(`${API_URL}/trips/${action.payload.tripId}/pod`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.payload.body) });
        if (action.type === 'INCIDENT') await fetch(`${API_URL}/trips/${action.payload.tripId}/incident`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action.payload.body) });
        rest = rest.filter(r => r.id !== action.id);
      } catch (_e) {
        break;
      }
    }
    setQueue(rest);
    setSyncing(false);
  }

  async function quickLogin(role: Role) {
    const user = seedUsers.find(u => u.role === role) || null;
    setCurrentUser(user);
  }

  function createTrip() {
    const nextId = `${Date.now()}`;
    const trip: Trip = {
      id: nextId, code: `TRP-${String(trips.length + 1).padStart(4, '0')}`, customerId: createForm.customerId, origin: createForm.origin, destination: createForm.destination,
      appointmentAt: appointment.toISOString(), estimatedFare: Number(createForm.fare || 0), notes: createForm.notes, status: 'pending', evidenceOk: false, readyForBilling: false, events: [
        { id: `E-${nextId}`, eventType: 'created', notes: 'Viaje creado desde app', createdAt: new Date().toISOString() },
      ],
    };
    setTrips(t => [trip, ...t]);
    addToQueue('CREATE_TRIP', {
      customer_id: trip.customerId, origin: trip.origin, destination: trip.destination, appointment_at: trip.appointmentAt, estimated_fare: trip.estimatedFare, notes: trip.notes,
    });
    setShowCreate(false);
  }

  function assignTrip(tripId: string, driverId: number, vehicleId: number) {
    setTrips(prev => prev.map(t => t.id === tripId ? {
      ...t, driverId, vehicleId, status: 'assigned',
      events: [{ id: `E-${Date.now()}`, eventType: 'assigned', notes: 'Asignado', createdAt: new Date().toISOString() }, ...t.events],
    } : t));
    addToQueue('ASSIGN_TRIP', { tripId, body: { driver_id: driverId, vehicle_id: vehicleId } });
  }

  function updateStatus(tripId: string, eventType: EventType, status: TripStatus, notes?: string, lat?: number, lng?: number) {
    const event: TripEvent = { id: `E-${Date.now()}`, eventType, notes, createdAt: new Date().toISOString(), lat, lng };
    setTrips(prev => prev.map(t => t.id === tripId ? { ...t, status, events: [event, ...t.events] } : t));
    addToQueue('STATUS', { tripId, body: { event_type: eventType, status, notes, lat, lng, user_id: currentUser?.id } });
  }

  async function pickPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permiso requerido', 'Activa permisos de galería');
    const result = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, quality: 0.4, base64: true });
    if (!result.canceled && podPhotos.length < 3) {
      const b64 = result.assets[0].base64;
      if (b64) setPodPhotos(prev => [...prev, `data:image/jpeg;base64,${b64}`]);
    }
  }

  async function getLocation() {
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (!p.granted) return { lat: 19.4326, lng: -99.1332 };
      const current = await Location.getCurrentPositionAsync({});
      return { lat: current.coords.latitude, lng: current.coords.longitude };
    } catch {
      return { lat: 19.4326, lng: -99.1332 };
    }
  }

  async function submitPod(trip: Trip) {
    if (!signatureData || podPhotos.length < 1) {
      return Alert.alert('ePOD incompleto', 'Firma y al menos 1 foto son obligatorias.');
    }
    const loc = await getLocation();
    const deliveredAt = new Date().toISOString();
    const pod: PodEvidence = { signature: signatureData, photos: podPhotos, notes: podNotes, deliveredAt, lat: loc.lat, lng: loc.lng };
    setTrips(prev => prev.map(t => t.id === trip.id ? {
      ...t, status: 'delivered', evidenceOk: true, readyForBilling: true, pod,
      events: [{ id: `E-${Date.now()}`, eventType: 'delivered', notes: 'Entregué con ePOD', createdAt: deliveredAt, lat: loc.lat, lng: loc.lng }, ...t.events],
    } : t));
    addToQueue('POD', { tripId: trip.id, body: { signature: pod.signature, photos: pod.photos, notes: pod.notes, delivered_at: pod.deliveredAt, lat: pod.lat, lng: pod.lng, user_id: currentUser?.id } });
    setSignatureData(''); setPodPhotos([]); setPodNotes('');
    Alert.alert('Entrega registrada', 'Viaje listo para cobrar');
  }

  async function submitIncident(trip: Trip) {
    const when = new Date().toISOString();
    setTrips(prev => prev.map(t => t.id === trip.id ? {
      ...t, status: 'incident', incident: { reason: incidentReason, note: incidentNote, createdAt: when }, readyForBilling: false,
      events: [{ id: `E-${Date.now()}`, eventType: 'incident', notes: incidentReason, createdAt: when }, ...t.events],
    } : t));
    addToQueue('INCIDENT', { tripId: trip.id, body: { reason: incidentReason, notes: incidentNote, reported_at: when, user_id: currentUser?.id } });
    Alert.alert('Incidencia reportada');
  }

  async function exportBilling(type: 'csv' | 'pdf') {
    if (!billingTrips.length) return Alert.alert('Sin datos', 'No hay entregas listas para cobrar.');
    const rows = billingTrips.map(t => {
      const customer = seedCustomers.find(c => c.id === t.customerId)?.name || '';
      return `${customer},${t.code},${new Date(t.appointmentAt).toLocaleString()},${t.evidenceOk ? 'OK' : 'NO'}`;
    });
    if (type === 'csv') {
      const csv = `cliente,viaje,fecha,evidencia_ok\n${rows.join('\n')}`;
      const path = `${FileSystem.cacheDirectory}relacion-entregas.csv`;
      await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path);
    } else {
      const html = `<h1>Relacion de Entregas</h1><p>Demo TMS Lite + ePOD</p><table border="1" cellspacing="0" cellpadding="6"><tr><th>Cliente</th><th>Viaje</th><th>Fecha</th><th>Evidencia</th></tr>${billingTrips.map(t => `<tr><td>${seedCustomers.find(c => c.id === t.customerId)?.name || ''}</td><td>${t.code}</td><td>${new Date(t.appointmentAt).toLocaleString()}</td><td>${t.evidenceOk ? 'OK' : 'NO'}</td></tr>`).join('')}</table>`;
      const result = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(result.uri);
    }
  }

  const visibleTrips = trips.filter(t => {
    if (currentUser?.role === 'driver' && t.driverId !== currentUser.id) return false;
    if (filter === 'all') return true;
    return t.status === filter;
  });

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <Text style={styles.title}>TMS Lite + ePOD</Text>
        <Text style={styles.subtitle}>Demo Tour: control operativo, evidencia de entrega y salida a cobro.</Text>
        <Pressable style={styles.primaryBtn} onPress={() => quickLogin('operations')}><Text style={styles.btnText}>Entrar como Operaciones</Text></Pressable>
        <Pressable style={styles.secondaryBtn} onPress={() => quickLogin('driver')}><Text style={styles.btnText}>Entrar como Operador</Text></Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.title}>TMS Lite + ePOD</Text>
        <Text style={styles.badge}>{currentUser.role === 'operations' ? 'Operaciones' : 'Operador'} · {isOnline ? 'Online' : 'Offline'} · Cola {queue.length}</Text>
      </View>

      {currentUser.role === 'operations' && (
        <View>
          <View style={styles.cards}>
            <Metric label="Pendiente" value={dashboard.pending} /><Metric label="En ruta" value={dashboard.inRoute} />
            <Metric label="Entregado" value={dashboard.delivered} /><Metric label="Incidencia" value={dashboard.incident} />
            <Metric label="Listo cobrar" value={dashboard.billing} />
          </View>
          <Pressable style={styles.primaryBtn} onPress={() => setShowCreate(!showCreate)}><Text style={styles.btnText}>Crear viaje</Text></Pressable>
          {showCreate && (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Nuevo viaje</Text>
              <Picker selectedValue={createForm.customerId} onValueChange={v => setCreateForm({ ...createForm, customerId: Number(v) })}>
                {seedCustomers.map(c => <Picker.Item key={c.id} label={c.name} value={c.id} />)}
              </Picker>
              <TextInput style={styles.input} placeholder="Origen" value={createForm.origin} onChangeText={origin => setCreateForm({ ...createForm, origin })} />
              <TextInput style={styles.input} placeholder="Destino" value={createForm.destination} onChangeText={destination => setCreateForm({ ...createForm, destination })} />
              <TextInput style={styles.input} placeholder="Tarifa estimada" keyboardType="numeric" value={createForm.fare} onChangeText={fare => setCreateForm({ ...createForm, fare })} />
              <DateTimePicker value={appointment} mode="datetime" onChange={(_, d) => d && setAppointment(d)} />
              <TextInput style={styles.input} placeholder="Notas" value={createForm.notes} onChangeText={notes => setCreateForm({ ...createForm, notes })} />
              <Pressable style={styles.primaryBtn} onPress={createTrip}><Text style={styles.btnText}>Guardar viaje</Text></Pressable>
            </View>
          )}
        </View>
      )}

      <View style={styles.filters}>
        {['all', 'pending', 'assigned', 'in_route', 'delivered', 'incident', 'at_risk'].map(s => (
          <Pressable key={s} onPress={() => setFilter(s)} style={[styles.filterChip, filter === s && styles.filterChipOn]}><Text>{s}</Text></Pressable>
        ))}
      </View>

      <FlatList
        data={visibleTrips}
        keyExtractor={i => i.id}
        renderItem={({ item }) => (
          <Pressable style={styles.tripCard} onPress={() => setSelectedTripId(item.id)}>
            <Text style={styles.tripCode}>{item.code} · {item.status}</Text>
            <Text>{seedCustomers.find(c => c.id === item.customerId)?.name}</Text>
            <Text>{item.origin} → {item.destination}</Text>
            <Text>Cita: {new Date(item.appointmentAt).toLocaleString()}</Text>
          </Pressable>
        )}
      />

      {currentUser.role === 'operations' && (
        <View style={styles.exportRow}>
          <Pressable style={styles.secondaryBtn} onPress={() => exportBilling('csv')}><Text style={styles.btnText}>Exportar CSV</Text></Pressable>
          <Pressable style={styles.primaryBtn} onPress={() => exportBilling('pdf')}><Text style={styles.btnText}>Exportar PDF</Text></Pressable>
        </View>
      )}

      {selectedTrip && (
        <ScrollView style={styles.panel}>
          <Text style={styles.panelTitle}>Detalle {selectedTrip.code}</Text>
          <Text>{selectedTrip.origin} → {selectedTrip.destination}</Text>
          <Text>Tarifa ${selectedTrip.estimatedFare.toFixed(2)}</Text>
          {currentUser.role === 'operations' && (
            <View>
              <Text style={styles.smallTitle}>Asignar</Text>
              <View style={styles.row}>
                <Pressable style={styles.primaryBtn} onPress={() => assignTrip(selectedTrip.id, 2, 1)}><Text style={styles.btnText}>Luis + UN-101</Text></Pressable>
                <Pressable style={styles.secondaryBtn} onPress={() => setSelectedTripId(null)}><Text style={styles.btnText}>Cerrar</Text></Pressable>
              </View>
            </View>
          )}
          {currentUser.role === 'driver' && (
            <View>
              <Text style={styles.smallTitle}>Acciones operador</Text>
              <View style={styles.row}>
                <Pressable style={styles.primaryBtn} onPress={async () => { const l = await getLocation(); updateStatus(selectedTrip.id, 'in_route', 'in_route', 'Inicio ruta', l.lat, l.lng); }}><Text style={styles.btnText}>Iniciar ruta</Text></Pressable>
                <Pressable style={styles.secondaryBtn} onPress={async () => { const l = await getLocation(); updateStatus(selectedTrip.id, 'arrived', 'arrived', 'Llegué', l.lat, l.lng); }}><Text style={styles.btnText}>Llegué</Text></Pressable>
              </View>
              <Text style={styles.smallTitle}>ePOD</Text>
              <TextInput style={styles.input} placeholder="Notas de entrega" value={podNotes} onChangeText={setPodNotes} />
              <Pressable style={styles.secondaryBtn} onPress={pickPhoto}><Text style={styles.btnText}>Agregar foto ({podPhotos.length}/3)</Text></Pressable>
              <View style={{ height: 140, marginVertical: 8, borderWidth: 1, borderColor: '#ddd' }}>
                <Signature onOK={(sign: string) => setSignatureData(sign)} descriptionText="Firma receptor" clearText="Borrar" confirmText="Guardar firma" autoClear />
              </View>
              <Pressable style={styles.primaryBtn} onPress={() => submitPod(selectedTrip)}><Text style={styles.btnText}>Entregué</Text></Pressable>
              <Text style={styles.smallTitle}>Incidencia</Text>
              <Picker selectedValue={incidentReason} onValueChange={v => setIncidentReason(String(v))}>
                {['rechazo', 'entrega parcial', 'daño', 'retraso'].map(r => <Picker.Item key={r} label={r} value={r} />)}
              </Picker>
              <TextInput style={styles.input} placeholder="Nota incidencia" value={incidentNote} onChangeText={setIncidentNote} />
              <Pressable style={styles.secondaryBtn} onPress={() => submitIncident(selectedTrip)}><Text style={styles.btnText}>Reportar incidencia</Text></Pressable>
              <Pressable style={styles.secondaryBtn} onPress={() => setSelectedTripId(null)}><Text style={styles.btnText}>Cerrar</Text></Pressable>
            </View>
          )}
          <Text style={styles.smallTitle}>Timeline</Text>
          {selectedTrip.events.map(e => (
            <Text key={e.id}>• {new Date(e.createdAt).toLocaleString()} · {e.eventType} {e.notes ? `· ${e.notes}` : ''}</Text>
          ))}
        </ScrollView>
      )}

      <Pressable style={styles.logout} onPress={() => setCurrentUser(null)}><Text style={styles.btnText}>Cambiar modo</Text></Pressable>
    </SafeAreaView>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (<View style={styles.metric}><Text style={styles.metricValue}>{value}</Text><Text>{label}</Text></View>);
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f7fb', padding: 12 },
  header: { marginBottom: 8 }, title: { fontSize: 24, fontWeight: '700', color: '#14213d' },
  subtitle: { marginVertical: 10, color: '#333' }, badge: { color: '#465' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  metric: { backgroundColor: '#fff', padding: 10, minWidth: 100, borderRadius: 10 }, metricValue: { fontSize: 20, fontWeight: '700' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
  filterChip: { paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#e7eaf3', borderRadius: 30 },
  filterChipOn: { backgroundColor: '#9ec5ff' }, tripCard: { backgroundColor: '#fff', padding: 10, borderRadius: 10, marginBottom: 8 },
  tripCode: { fontWeight: '700' }, panel: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginVertical: 8, maxHeight: Platform.OS === 'web' ? 500 : 420 },
  panelTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8 }, smallTitle: { marginTop: 10, marginBottom: 4, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 8, marginVertical: 4, backgroundColor: '#fff' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }, exportRow: { flexDirection: 'row', gap: 10, marginVertical: 8 },
  primaryBtn: { backgroundColor: '#1d4ed8', padding: 10, borderRadius: 8, marginVertical: 4 },
  secondaryBtn: { backgroundColor: '#2563eb', padding: 10, borderRadius: 8, marginVertical: 4, opacity: 0.9 },
  btnText: { color: '#fff', fontWeight: '700' }, logout: { backgroundColor: '#0f172a', borderRadius: 8, padding: 10, marginTop: 6, alignItems: 'center' },
});
