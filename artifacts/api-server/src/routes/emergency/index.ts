import { Router, type IRouter } from "express";

const router: IRouter = Router();

const emergencyNumbers = [
  {
    category: "Police",
    name: "National Emergency (Police)",
    number: "999",
    description: "For police emergencies, crime, safety threats",
  },
  {
    category: "Ambulance",
    name: "Ambulance Service",
    number: "199",
    description: "For medical emergencies, ambulance dispatch",
  },
  {
    category: "Fire",
    name: "Fire Service & Civil Defence",
    number: "199",
    description: "For fires, rescue operations",
  },
  {
    category: "RAB",
    name: "Rapid Action Battalion (RAB)",
    number: "01730-336498",
    description: "Elite anti-crime force for serious crimes",
  },
  {
    category: "Hospital",
    name: "Dhaka Medical College Hospital",
    number: "02-55165088",
    description: "Largest public hospital in Dhaka",
  },
  {
    category: "Hospital",
    name: "Square Hospital Emergency",
    number: "01914-004444",
    description: "Private hospital emergency services",
  },
  {
    category: "Hospital",
    name: "Evercare Hospital Emergency",
    number: "10678",
    description: "Private hospital emergency services",
  },
  {
    category: "Mental Health",
    name: "Kaan Pete Roi (Mental Health Helpline)",
    number: "01779-554391",
    description: "Free emotional support and mental health helpline",
  },
  {
    category: "Women",
    name: "National Women Helpline",
    number: "109",
    description: "For violence against women, harassment",
  },
  {
    category: "Child",
    name: "Child Helpline",
    number: "1098",
    description: "For child abuse, missing children",
  },
];

router.get("/numbers", async (_req, res): Promise<void> => {
  res.json(emergencyNumbers);
});

export default router;
