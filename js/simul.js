const animal = new URLSearchParams(location.search).get("animal");
const animalSelect = document.getElementById("animalSelect");
const exists = Array.from(animalSelect.options).some((option) => option.value === animal);

if (exists) {
  animalSelect.value = animal;
}