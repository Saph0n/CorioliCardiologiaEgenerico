import { describe, expect, it, vi } from "vitest";
import { CsvImportService } from "../CsvImportService";
import { PatientService } from "../OfflineServices";

const file = (testo: string) => new File([testo], "export_patients");

describe("import Doctorlib", () => {
  it.each([";", ",", "\t"])("legge il CSV separato da %j", async (sep) => {
    vi.spyOn(PatientService, "getAllPatients").mockResolvedValue([]);
    const add = vi.spyOn(PatientService, "addPatient").mockImplementation(async (p) => ({ ...p, id: "1" }) as never);
    const csv = [["id", "last_name", "first_name"], ["1", "Rossi", "Ada"]].map((r) => r.join(sep)).join("\n");
    expect((await CsvImportService.importDoctorlibPatients(file(csv))).patientsImported).toBe(1);
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ cognome: "Rossi", nome: "Ada" }));
  });

  it("legge il titolo come sesso e non accorpa i familiari con lo stesso telefono", async () => {
    vi.spyOn(PatientService, "getAllPatients").mockResolvedValue([]);
    const add = vi.spyOn(PatientService, "addPatient").mockImplementation(async (p) => ({ ...p, id: "1" }) as never);
    add.mockClear();
    const csv = "gender;last_name;first_name;phone_number\nSig.;Rossi;Ugo;39333\nSig.ra;Rossi;Ada;39333\nSig.ra/Sig.;Rossi;Lia;39333";
    expect((await CsvImportService.importDoctorlibPatients(file(csv))).patientsImported).toBe(3);
    expect(add.mock.calls.map(([p]) => p.sesso)).toEqual(["M", "F", undefined]);
  });

  it("rifiuta un file che non è un CSV di pazienti", async () => {
    vi.spyOn(PatientService, "getAllPatients").mockResolvedValue([]);
    await expect(CsvImportService.importDoctorlibPatients(file("PK\u0003\u0004 numbers"))).rejects.toThrow("CSV");
  });
});
